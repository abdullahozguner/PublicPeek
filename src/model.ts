import { fileLabel, type Snapshot } from './scan'

export type Selection = ReadonlySet<string>
export function needsReview(f: Snapshot) {
  return f.status !== 'text' || !!f.findings.length
}
export function defaults(files: Snapshot[]) {
  return new Set(files.filter((f) => !needsReview(f)).map((f) => f.path))
}
export function unscanned(f: Snapshot) {
  return f.status !== 'text' && f.status !== 'git'
}
export function summary(files: Snapshot[], chosen: Selection) {
  const selected = files.filter((f) => f.status !== 'git' && chosen.has(f.path))
  const findings = selected.reduce((n, f) => n + f.findings.length, 0)
  const ai = selected.filter((f) => f.status === 'text')
  const github = files.filter((f) => f.simulated && f.status !== 'git')
  return {
    selected,
    findings,
    totalFindings: files.reduce((n, f) => n + f.findings.length, 0),
    ai,
    github,
    unscanned: files.filter(unscanned),
    selectedUnscanned: selected.filter(unscanned),
    excluded: files.length - selected.length,
  }
}

// A file can have several hints and an unscanned body. List and count it once.
export function reviewSelection(files: Snapshot[], chosen: Selection) {
  const { selected, ai, selectedUnscanned } = summary(files, chosen)
  const flagged = selected.filter((f) => f.findings.length > 0)
  const unscannedOnly = selectedUnscanned.filter((f) => !f.findings.length)
  return {
    included: [...flagged, ...unscannedOnly, ...selected.filter((f) => !needsReview(f))],
    excluded: files.filter((f) => f.status === 'git' || !chosen.has(f.path)),
    withFindings: flagged.length,
    unscanned: selectedUnscanned.length,
    affected: flagged.length + unscannedOnly.length,
    both: selectedUnscanned.length - unscannedOnly.length,
    textFiles: ai.length,
    maskedNames: selected.some((f) => fileLabel(f) !== f.path),
  }
}

export function assemble(files: Snapshot[]) {
  return files
    .filter((f) => f.status === 'text')
    .map((f) => '--- ' + fileLabel(f) + ' ---\n' + f.preview)
    .join('\n\n')
}
// Page boundaries never bisect a surrogate pair. Joining the pages is lossless.
export function pages(text: string, limit = 32768) {
  if (limit < 2) throw new RangeError()
  const parts = []
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + limit)
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--
    parts.push(text.slice(start, end))
    start = end
  }
  return parts
}
export function sizeOf(files: Snapshot[]) {
  return files.reduce((n, f) => n + f.size, 0)
}
export function bytes(n: number) {
  if (n < 1024) return n + ' B'
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KiB'
  return (n / 1048576).toFixed(1) + ' MiB'
}
export function count(n: number, word = 'file') {
  return n + ' ' + word + (n === 1 ? '' : 's')
}
