import { scan } from './scan'
import { archive } from './archive'
import type { InputFile } from './imports'
import type { Snapshot } from './scan'

type SampleInput = Omit<InputFile, 'file'> & { sampleBytes: ArrayBuffer }
export type Job = { files: (InputFile | SampleInput)[] } | { selected: Snapshot[]; paths: string[] }
export type Result =
  { progress: number } | { files: Snapshot[] } | { zip: Uint8Array<ArrayBuffer> } | { error: true }
function send(value: Result, transfer: Transferable[] = []) {
  postMessage(value, { transfer })
}
self.onmessage = async (event: MessageEvent<Job>) => {
  try {
    const data = event.data
    if ('files' in data) {
      const inputs = data.files.map((input) => {
        if ('file' in input) return input
        const { path, simulated, sampleBytes } = input
        if (
          import.meta.env.MODE !== 'offline' ||
          typeof simulated !== 'boolean' ||
          !(sampleBytes instanceof ArrayBuffer)
        )
          throw new Error()
        return {
          path,
          simulated,
          file: { size: sampleBytes.byteLength, arrayBuffer: async () => sampleBytes },
        }
      })
      const files = await scan(inputs, (progress) => send({ progress }))
      send(
        { files },
        files.map((f) => f.bytes.buffer),
      )
    } else {
      const zip = archive(data.selected, new Set(data.paths))
      send({ zip }, [zip.buffer])
    }
  } catch {
    send({ error: true })
  }
}
