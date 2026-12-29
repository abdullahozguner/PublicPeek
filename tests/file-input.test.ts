import { describe, it, expect } from 'vitest'
import { scan } from '../src/scan'
import { fromDrop, fromPicker } from '../src/imports'

describe('file boundaries', () => {
  it('rejects a literal backslash in a filename instead of inventing a directory', () => {
    const literal = new File(['Example'], 'nested\\name.txt')
    expect(() => fromPicker([literal])).toThrow(/name/)
    expect(() =>
      fromPicker([Object.assign(literal, { webkitRelativePath: 'project/nested\\name.txt' })]),
    ).toThrow(/name/)
  })
  it('rejects mixed separators or a relative path that disagrees with the actual name', () => {
    for (const webkitRelativePath of ['root/a\\b/x', 'root/y', 'root\\x/y']) {
      const file = Object.assign(new File(['x'], 'x'), { webkitRelativePath })
      expect(() => fromPicker([file])).toThrow(/name/)
    }
  })
  it('rejects a dropped folder with a literal separator before reading its children', async () => {
    let visited = false
    const root = {
      name: 'sample\\docs',
      isDirectory: true,
      createReader: () => {
        visited = true
        throw Error()
      },
    }
    const data = { items: [{ kind: 'file', webkitGetAsEntry: () => root }] } as unknown as DataTransfer
    await expect(fromDrop(data, new AbortController().signal)).rejects.toThrow(/name/)
    expect(visited).toBe(false)
  })
})

describe('disk snapshots', () => {
  function snapshot(
    failures: number,
    name = 'NotFoundError',
    lastModified = 1600000000000,
    short = false,
  ) {
    let calls = 0
    const file = new File(['hello'], 'demo.txt', { lastModified })
    const read = file.arrayBuffer.bind(file)
    file.arrayBuffer = async () => {
      if (++calls <= failures) throw new DOMException('Synthetic error', name)
      return short ? new ArrayBuffer(1) : read()
    }
    return { run: () => scan([{ file, path: file.name }], () => {}), count: () => calls }
  }
  it('recovers the same immutable file after transient whole-second timestamp read errors', async () => {
    const file = snapshot(3)
    expect((await file.run())[0].preview).toBe('hello')
    expect(file.count()).toBe(4)
  })
  it('bounds attempts for an unavailable file and never returns an incomplete snapshot', async () => {
    const file = snapshot(1000)
    await expect(file.run()).rejects.toThrow()
    expect(file.count()).toBe(24)
  })
  it('does not retry a denial, precise timestamp, short read or other error', async () => {
    for (const file of [
      snapshot(1, 'NotAllowedError'),
      snapshot(1, 'NotFoundError', 1600000000001),
      snapshot(0, undefined, undefined, true),
      snapshot(1, 'NotReadableError'),
    ]) {
      await expect(file.run()).rejects.toThrow()
      expect(file.count()).toBe(1)
    }
  })
})
