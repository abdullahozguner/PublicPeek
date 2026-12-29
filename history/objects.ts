import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash } from 'node:crypto'
import { remaining } from './git.ts'
import { limits, Stop } from './report.ts'

// Git frames binary contents by size. Neither paths nor commit messages are line delimiters.
function frames(stream: NodeJS.ReadableStream) {
  const iterator = stream[Symbol.asyncIterator]()
  let available: Buffer = Buffer.alloc(0)
  async function fill() {
    const chunk = await iterator.next()
    if (chunk.done || !Buffer.isBuffer(chunk.value)) throw new Stop('gitRead')
    available = chunk.value
  }
  async function header(id: string, type: string) {
    let line = ''
    while (true) {
      if (!available.length) await fill()
      const lf = available.indexOf(10)
      const length = lf < 0 ? available.length : lf
      if (line.length + length > 128) throw new Stop('gitRead')
      line += available.toString('latin1', 0, length)
      available = available.subarray(length + 1)
      if (lf >= 0) break
    }
    if (line === id + ' missing') return null
    const [oid, kind, size, extra] = line.split(' ')
    if (oid !== id || kind !== type || !/^\d+$/.test(size) || extra !== undefined)
      throw new Stop('invalidObject')
    return Number(size)
  }
  async function body(size: number) {
    const result = Buffer.alloc(size)
    let offset = 0
    while (offset < size) {
      if (!available.length) await fill()
      const copied = available.copy(result, offset)
      available = available.subarray(copied)
      offset += copied
    }
    if (!available.length) await fill()
    if (available[0] !== 10) throw new Stop('gitRead')
    available = available.subarray(1)
    return result
  }
  return { header, body }
}

export type Objects = {
  read: (id: string, type: 'commit' | 'tree') => Promise<Buffer | null>
  blobsPresent: (ids: string[]) => Promise<boolean>
}

// A single Git process serves only full, validated IDs. Ask for type and length first.
// Never request blob contents, run filters, follow symlinks or enter a submodule.
export async function withObjects(
  child: ChildProcessWithoutNullStreams,
  deadline: number,
  scan: (objects: Objects) => Promise<void>,
) {
  const input = frames(child.stdout)
  let metadata = 0
  let diagnostic = false
  let timedOut = false
  const timer = setTimeout(
    () => {
      timedOut = true
      child.kill()
    },
    Math.max(1, deadline - performance.now()),
  )
  const closed = new Promise<boolean>((resolve) => {
    child.on('error', () => resolve(false))
    child.stdin.on('error', () => {
      diagnostic = true
      child.kill()
    })
    child.stderr.on('data', () => {
      diagnostic = true
    })
    child.on('close', (code) => resolve(code === 0 && !diagnostic))
  })
  try {
    await scan({
      async read(id, type) {
        remaining(deadline)
        child.stdin.write('info ' + id + '\n')
        const size = await input.header(id, type)
        if (size === null) return null
        metadata += size
        if (size > limits.objectBytes) throw new Stop('objectLimit')
        if (metadata > limits.metadataBytes) throw new Stop('metadataLimit')
        child.stdin.write('contents ' + id + '\n')
        if ((await input.header(id, type)) !== size) throw new Stop('gitRead')
        const bytes = await input.body(size)
        const hash = createHash(id.length === 40 ? 'sha1' : 'sha256')
        if (
          hash
            .update(type + ' ' + size + '\0')
            .update(bytes)
            .digest('hex') !== id
        )
          throw new Stop('invalidObject')
        return bytes
      },
      async blobsPresent(ids) {
        let present = true
        for (let i = 0; i < ids.length; i += 256) {
          remaining(deadline)
          const batch = ids.slice(i, i + 256)
          child.stdin.write(batch.map((id) => 'info ' + id + '\n').join(''))
          for (const id of batch) if ((await input.header(id, 'blob')) === null) present = false
        }
        return present
      },
    })
    child.stdin.end()
    if (!(await closed)) throw new Stop('gitRead')
  } catch (error) {
    child.kill()
    await closed
    if (timedOut) throw new Stop('timeout')
    throw error instanceof Stop ? error : new Stop('gitRead')
  } finally {
    clearTimeout(timer)
  }
}
