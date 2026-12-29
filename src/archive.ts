import { checkManifest, ReviewError } from './paths'
import type { Snapshot } from './scan'
import type { Selection } from './model'

// Classic ZIP, method STORE. No local times, extra fields, directory records or comments.
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let b = 0; b < 8; b++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
  return i
})
function crc32(data: Uint8Array) {
  let crc = 0xffffffff
  for (const b of data) crc = (crc >>> 8) ^ table[(crc ^ b) & 255]
  return (crc ^ 0xffffffff) >>> 0
}
export function archive(files: Snapshot[], chosen: Selection) {
  const entries = files.filter((f) => chosen.has(f.path))
  checkManifest(entries, true)
  if (
    entries.length !== chosen.size ||
    entries.some((f) => f.size !== f.bytes.length || f.status === 'git')
  ) {
    throw new ReviewError('Incomplete selection. Reopen the folder and review again.')
  }
  const names = entries.map((f) => new TextEncoder().encode(f.path))
  const directory = entries.reduce((sum, f, i) => sum + 30 + names[i].length + f.size, 0)
  const tail = names.reduce((sum, name) => sum + 46 + name.length, 0)
  const out = new Uint8Array(directory + tail + 22)
  const view = new DataView(out.buffer)
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true)
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true)
  let offset = 0,
    index = directory
  for (const [i, f] of entries.entries()) {
    const name = names[i],
      crc = crc32(f.bytes)
    u32(offset, 0x04034b50)
    u32(index, 0x02014b50)
    u16(index + 4, 20)
    for (const pos of [offset + 4, index + 6]) {
      u16(pos, 20)
      u16(pos + 2, 0x0800) // UTF-8
      u16(pos + 8, 33) // 1980-01-01
      u32(pos + 10, crc)
      u32(pos + 14, f.size)
      u32(pos + 18, f.size)
      u16(pos + 22, name.length)
    }
    u32(index + 42, offset)
    out.set(name, index + 46)
    index += 46 + name.length
    out.set(name, offset + 30)
    offset += 30 + name.length
    out.set(f.bytes, offset)
    offset += f.size
  }
  if (offset !== directory || index !== out.length - 22) throw new ReviewError('Incomplete archive.')
  u32(index, 0x06054b50)
  u16(index + 8, entries.length)
  u16(index + 10, entries.length)
  u32(index + 12, tail)
  u32(index + 16, directory)
  return out
}
