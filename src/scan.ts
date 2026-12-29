import { checkManifest, isGit, MAX_TEXT } from './paths'
import { sensitive } from './sensitive'
import { readSnapshot } from './fileRead'
import type { InputFile } from './imports'

export const rules = {
  name: [
    'Sensitive filename',
    'This file often stores private configuration.',
    'Share a template with placeholder values instead.',
  ],
  credential: [
    'Possible credential',
    'A value looks like an access token, password or key.',
    'Remove the value before sharing.',
  ],
  email: ['Email address', 'This address may identify someone.', 'Replace it with a fictional address.'],
  path: [
    'Local path',
    'An absolute path can reveal a username or workspace.',
    'Use a project-relative path.',
  ],
  note: [
    'Private note',
    'The name or text suggests an internal note.',
    'Check the audience or leave this file out.',
  ],
}
export type Kind = keyof typeof rules
export type Finding = { kind: Kind; line?: number; label?: string }
export type Status = 'text' | 'binary' | 'large' | 'complex' | 'git'
export type Snapshot = {
  path: string
  maskedPath?: string
  size: number
  bytes: Uint8Array<ArrayBuffer>
  status: Status
  findings: Finding[]
  preview?: string
  simulated: boolean
}
export const statuses: Record<Status, string> = {
  text: 'Scanned as UTF-8',
  binary: 'Unscanned · Binary or unsupported encoding',
  large: 'Unscanned · Larger than 512 KiB',
  complex: 'Unscanned · Too many matches or lines',
  git: 'Git metadata · Always excluded',
}
const binaryType =
  /\.(?:bin|pdf|png|jpe?g|gif|webp|ico|bmp|tiff?|heic|avif|woff2?|otf|ttf|eot|zip|7z|rar|tar|gz|bz2|xz|wasm|exe|dll|so|dylib|class|pyc|sqlite3?|db|pfx|p12|docx?|xlsx?|pptx?|mp[34]|wav|avi|mov|webm)$/i
const noteFile = /(?:^|[./_-])(?:notes?|private|internal|scratch|diary|confidential)(?:[._/-]|$)/i
const credential =
  /(?:api[ _-]?key|access[ _-]?key(?:[ _-]?id)?|password|passwd|pwd|secret|token|private[ _-]?key|authorization|database_url)["']?\s*[:=]\s*["']?[^\s"'\x60,;}]|(?:gh[pousr]_|github_pat_|sk[-_]|xox[baprs]-)[\w-]{8,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{20,}|\bbearer\s+\S+|:\/\/[^/:\s]{1,128}:[^/@\s]+@|eyJ[\w-]{8,}\.[\w-]{4,}\.[\w-]{4,}/i
const pem = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/i
const email = /[\w.+%-]{1,128}@[\w.-]{1,200}\.[a-z]{2,}/i
const local =
  /(?:\b[a-z]:[\\/]|\\\\[^\\\s]+\\|(?:^|[\s"'=(\x60])\/(?:Users|home|root|var|tmp|private|etc|mnt|opt|Volumes|srv|workspace|projects?|data|usr|Desktop|Documents)(?:\/|$))/i
const note =
  /\b(?:private notes?|internal only|do not (?:share|publish|distribute)|confidential|personal notes?|for my eyes only)\b/i

export function displayPath(path: string) {
  return path
    .split('/')
    .map((p) => (email.test(p) || credential.test(p) || pem.test(p) ? '[masked name]' : p))
    .join('/')
}

export function fileLabel(file: Snapshot) {
  return file.maskedPath ?? displayPath(file.path)
}

export function inspect(path: string, bytes: Snapshot['bytes'], simulated = false): Snapshot {
  const findings: Finding[] = []
  const base = { path, bytes, size: bytes.length, simulated, findings }
  if (sensitive.test(path)) findings.push({ kind: 'name' })
  if (noteFile.test(path)) findings.push({ kind: 'note' })
  if (email.test(path)) findings.push({ kind: 'email' })
  if (credential.test(path) || pem.test(path)) findings.push({ kind: 'credential' })
  if (bytes.length > MAX_TEXT) return { ...base, status: 'large' }
  if (binaryType.test(path)) return { ...base, status: 'binary' }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return { ...base, status: 'binary' }
  }
  if (/[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/.test(text)) return { ...base, status: 'binary' }
  const lines = text.split(/\r\n?|\n|\u2028|\u2029/)
  if (lines.length > 20000) return { ...base, status: 'complex' }
  const privateKey = pem.test(text)
  const hideFile = privateKey || sensitive.test(path) || noteFile.test(path)
  let privateNote = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const before = findings.length
    if (pem.test(line) || credential.test(line)) {
      // Only show a short conventional variable name, never part of its value.
      const label = line.match(/^\s*([A-Z][A-Z0-9_]{0,32}(?:API_KEY|TOKEN|PASSWORD|SECRET))\s*=/)?.[1]
      findings.push({
        kind: 'credential',
        line: i + 1,
        label: label && !credential.test(label) ? label : undefined,
      })
    }
    if (line.includes('@') && email.test(line)) findings.push({ kind: 'email', line: i + 1 })
    if (local.test(line)) findings.push({ kind: 'path', line: i + 1 })
    if (note.test(line)) {
      privateNote = true
      if (!noteFile.test(path)) findings.push({ kind: 'note', line: i + 1 })
    }
    if (findings.length > 100) {
      findings.length = 100
      return { ...base, status: 'complex' }
    }
    if ((hideFile || before !== findings.length) && line.trim()) lines[i] = '[masked]'
  }
  return { ...base, status: 'text', preview: privateNote ? '[masked private note]' : lines.join('\n') }
}

export async function scan(
  files: (Omit<InputFile, 'file'> & { file: Pick<File, 'size' | 'arrayBuffer'> })[],
  onProgress: (count: number) => void,
): Promise<Snapshot[]> {
  checkManifest(files.map(({ path, file }) => ({ path, size: file.size })))
  const result: Snapshot[] = []
  for (const [index, { path, file, simulated }] of files.entries()) {
    if (isGit(path)) {
      result.push({
        path,
        size: file.size,
        status: 'git',
        bytes: new Uint8Array(0),
        findings: [],
        simulated: false,
      })
    } else {
      const bytes = new Uint8Array(await readSnapshot(file))
      if (bytes.length !== file.size) throw new Error()
      result.push(inspect(path, bytes, simulated))
    }
    const shown = displayPath(path)
    if (shown !== path) result[index].maskedPath = shown + ' (file ' + (index + 1) + ')'
    if (index % 20 === 0) onProgress(index + 1)
  }
  return result
}
