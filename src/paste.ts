import { inspect } from './scan'

export const sampleLog = [
  'POST /api/orders → HTTP 401 Unauthorized',
  'Authorization: Bearer fictional-demo-value',
  'Account: pilot@example.invalid',
  'at /home/fictional/orbit/src/orders.ts:42',
  'Retry stopped after 3 attempts.',
].join('\n')

export type PastePreview = { output: string; hidden: number; categories: string[] }
const limit = 64 * 1024
const labels = {
  credential: 'Credential',
  email: 'Email',
  path: 'Local path',
  note: 'Private note',
  name: 'Sensitive name',
}
// Terminal output also contains shell options, session cookies and wrapped values.
const extra =
  /(?:^|\s)--(?:password|token|api-key|secret|auth|access-token)\s+|\b(?:set-cookie|cookie|x-auth-token|x-api-key|session[_-]?id|client[_-]?secret)\s*[:=]|\bnpm_[\w-]{20,}|(?:authorization|api[ _-]?key|access[ _-]?key(?:[ _-]?id)?|password|passwd|pwd|secret|token|private[ _-]?key|database_url)\b["']?\s*[:=]/i
const wrapped =
  /[:=]\s*(?:["']?|[|>][-+]?|bearer|basic)\s*$|\\\s*$|[:=]\s*["'][^"']*$|[:=]\s*(?:\[|\{)\s*$/i
const tooLarge = { error: 'Use a shorter excerpt. The limit is 64 KiB.' }

export function maskPaste(raw: string): PastePreview | { error: string } {
  if (raw.length > limit || new TextEncoder().encode(raw).length > limit) return tooLarge
  // Remove conventional terminal colors before matching split labels.
  const text = raw.replace(/\x1b\[[0-9;:]*m/g, '').replace(/\r\n?|\u2028|\u2029/g, '\n')
  if (!text.trim()) return { error: 'Paste some text to review.' }
  if (
    /[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ud800-\udfff]/u.test(text)
  )
    return { error: 'Unsupported control or invisible characters. Paste plain text.' }
  const lines = text.split('\n')
  if (lines.length > 2000 || lines.some((l) => l.length > 4096))
    return { error: 'Use up to 2,000 lines with at most 4,096 characters per line.' }
  const bytes = new TextEncoder().encode(text)
  try {
    // No path, project state or original input is attached to a preview.
    const file = inspect('snippet.txt', bytes)
    const over = { error: 'Too many matches or unsupported text. Try a smaller excerpt.' }
    if (file.status !== 'text' || file.preview === undefined) return over
    const categories = new Set<string>()
    const masked = new Set<number>()
    let count = file.findings.length
    for (const { kind, line } of file.findings) {
      categories.add(labels[kind])
      if (line) masked.add(line - 1)
    }
    const preview = file.preview.split('\n')
    let all = file.findings.some((f) => f.kind === 'note')
    for (const [i, line] of lines.entries()) {
      if (extra.test(line)) {
        if (!masked.has(i) && ++count > 100) return over
        masked.add(i)
        categories.add('Credential')
      }
      if (masked.has(i) && wrapped.test(line)) all = true
      if (preview[i] !== line) masked.add(i)
    }
    const output = lines.map((line, i) => ((all || masked.has(i)) && line.trim() ? '[masked]' : line))
    return {
      output: output.join('\n'),
      hidden: output.filter((v, i) => v !== lines[i]).length,
      categories: [...categories],
    }
  } finally {
    bytes.fill(0)
  }
}
