export const MAX_FILES = 1500
export const MAX_TOTAL = 32 * 1024 * 1024
export const MAX_TEXT = 512 * 1024
export const MAX_DEPTH = 40

export class ReviewError extends Error {}

export function normalize(path: string) {
  const parts = path.replaceAll('\\', '/').split('/')
  // Keep the original Unicode spelling for the archive. Compare canonical forms separately.
  if (
    parts.length > MAX_DEPTH ||
    new TextEncoder().encode(path).length > 4096 ||
    parts.some((part) => {
      const p = part.normalize('NFKC')
      return (
        !p ||
        p === '.' ||
        p === '..' ||
        /[. ]$/.test(p) ||
        /[<>:"|?*\\/\p{Cc}\p{Cf}\p{Cs}]/u.test(p) ||
        /^(?:con|aux|prn|nul|com\d|lpt\d|conin\$|conout\$) *(?:\.|$)/i.test(p) ||
        new TextEncoder().encode(part).length > 255
      )
    })
  )
    throw new ReviewError(
      'Unsafe or unsupported path. Check for absolute names, traversal, reserved characters or long paths.',
    )
  return parts.join('/')
}

function key(path: string) {
  return path.normalize('NFKC').toUpperCase().toLowerCase()
}
export function isGit(path: string) {
  return path.split('/').some((segment) => /^(?:\.git|git~1)$/i.test(key(segment)))
}

export function checkManifest(items: { path: string; size: number }[], exporting = false) {
  if (!items.length) throw new ReviewError('No files selected.')
  if (items.length > MAX_FILES) throw new ReviewError('Too many files. Choose up to 1,500 files.')
  let size = 0
  const files = new Set<string>(),
    dirs = new Set<string>()
  for (const item of items) {
    const path = normalize(item.path)
    if (path !== item.path || (exporting && isGit(path)))
      throw new ReviewError('Invalid export path or Git metadata.')
    if (!Number.isSafeInteger(item.size) || item.size < 0) throw new ReviewError('Invalid file size.')
    if (!isGit(path)) size += item.size
    const id = key(path)
    const duplicate = new ReviewError(
      'Duplicate or conflicting paths. Check names, case and Unicode spelling.',
    )
    if (files.has(id) || dirs.has(id)) throw duplicate
    files.add(id)
    for (let i = id.indexOf('/'); i !== -1; i = id.indexOf('/', i + 1)) {
      const dir = id.slice(0, i)
      if (files.has(dir)) throw duplicate
      dirs.add(dir)
    }
  }
  if (size > MAX_TOTAL) throw new ReviewError('Folder exceeds 32 MiB. Choose a smaller set of files.')
}
