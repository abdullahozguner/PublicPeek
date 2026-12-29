import { sensitive } from '../src/sensitive.ts'
import { limits, Stop } from './report.ts'

function objectId(id: string, width: number) {
  if (id.length !== width || !/^[0-9a-f]+$/.test(id) || /^0+$/.test(id)) throw new Stop('invalidObject')
  return id
}

type Identity = { kind: 'unknown' } | { kind: 'other' | 'githubNoreply'; value: string }

function identity(field?: string): Identity {
  const email = field?.match(/^[^<>\0]*<([^<>\0-\x20\x7f@]+@[^<>\0-\x20\x7f@]+)> -?\d+ [+-]\d{4}$/)?.[1]
  if (!email) return { kind: 'unknown' }
  if (/^(?:[^@]+@users\.noreply\.github\.com|noreply@github\.com)$/i.test(email))
    return { kind: 'githubNoreply', value: email }
  return { kind: 'other', value: email }
}

// Read original identity headers before the first blank line. Ignore signed header
// continuations, message text, mailmaps, grafts and replace refs.
export function parseCommit(bytes: Buffer, width: number) {
  const end = bytes.indexOf('\n\n')
  if (end < 0) throw new Stop('invalidObject')
  const headers = bytes.toString('latin1', 0, end).split('\n')
  if (!headers[0].startsWith('tree ')) throw new Stop('invalidObject')
  const tree = objectId(headers[0].slice(5), width)
  const parents: string[] = []
  let author: string | undefined
  let committer: string | undefined
  for (let i = 1; i < headers.length; i++) {
    const line = headers[i]
    if (line.startsWith(' ')) continue
    if (line.startsWith('parent ')) parents.push(objectId(line.slice(7), width))
    else if (line.startsWith('author ') && author === undefined) author = line.slice(7)
    else if (line.startsWith('committer ') && committer === undefined) committer = line.slice(10)
    else if (/^(?:author|committer|parent|tree)\b/.test(line) || !line.includes(' '))
      throw new Stop('invalidObject')
  }
  return { tree, parents, author: identity(author), committer: identity(committer) }
}

export function* treeEntries(bytes: Buffer, width: number, prefix: string) {
  let offset = 0
  const names = new Set<string>()
  while (offset < bytes.length) {
    const space = bytes.indexOf(32, offset)
    const nul = bytes.indexOf(0, offset)
    if (space <= offset || nul <= space + 1 || nul + 1 + width / 2 > bytes.length)
      throw new Stop('invalidObject')
    if (prefix.length + nul - space - 1 > limits.pathBytes) throw new Stop('pathLimit')
    const mode = bytes.toString('latin1', offset, space)
    // Latin-1 is a lossless byte key, even for non-UTF-8 paths. Never display this string.
    const name = bytes.toString('latin1', space + 1, nul)
    if (name === '.' || name === '..' || name.includes('/') || names.has(name))
      throw new Stop('invalidObject')
    names.add(name)
    offset = nul + 1 + width / 2
    const id = objectId(bytes.toString('hex', nul + 1, offset), width)
    if (!['40000', '100644', '100755', '120000', '160000'].includes(mode))
      throw new Stop('invalidObject')
    yield { path: prefix + name, id, directory: mode === '40000', link: mode === '160000' }
  }
}

export function sensitivePath(path: string) {
  // A line break is legal in a Git name. Let the shared ASCII rule match across it.
  return sensitive.test(path.replace(/[\r\n]/g, ' '))
}
