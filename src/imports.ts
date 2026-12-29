import { MAX_DEPTH, MAX_FILES, normalize, ReviewError, checkManifest, isGit } from './paths'
export type InputFile = { path: string; file: File; simulated?: boolean }
export type Project = { name: string; files: InputFile[]; sample: boolean; flat: boolean }

function checkName(name: string) {
  if (!name || /[\\/]/.test(name))
    throw new ReviewError('Unsupported file or folder name. Check for literal path separators.')
}

export function fromPicker(list: File[]): Project {
  if (!list.length)
    throw new ReviewError('No files received. Choose a non-empty folder or use Choose files.')
  const multiple = list.some((f) => !f.webkitRelativePath)
  if (multiple && list.some((f) => f.webkitRelativePath))
    throw new ReviewError('Mixed paths. Choose one folder or individual files.')
  const name = multiple ? 'Selected files' : normalize(list[0].webkitRelativePath.split(/[\\/]/)[0])
  const files = list.map((file) => {
    checkName(file.name)
    const raw = file.webkitRelativePath
    const relative = file.webkitRelativePath?.replaceAll('\\', '/')
    // Some pickers use backslashes throughout. A mix can be a literal
    // backslash in a Unix filename. Never silently invent ZIP directories.
    if (
      !multiple &&
      ((raw.includes('/') && raw.includes('\\')) || relative.split('/').at(-1) !== file.name)
    )
      throw new ReviewError('Ambiguous file name. Check the folder and choose it again.')
    if (!multiple && !relative.startsWith(name + '/'))
      throw new ReviewError('Choose one root folder at a time.')
    return { path: normalize(multiple ? file.name : relative.slice(name.length + 1)), file }
  })
  return validate({ name, files, sample: false, flat: multiple })
}
function validate(project: Project) {
  if (isGit(project.name)) throw new ReviewError('Git metadata cannot be opened as a project.')
  checkManifest(project.files.map(({ path, file }) => ({ path, size: file.size })))
  return project
}

type Entry = FileSystemEntry
function readFile(entry: Entry) {
  return new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))
}
export async function fromDrop(data: DataTransfer, signal: AbortSignal): Promise<Project> {
  // Read all drag handles synchronously while the drag data store is accessible.
  const items = Array.from(data.items).filter((item) => item.kind === 'file')
  const entries = items.map((item) => item.webkitGetAsEntry?.())
  if (!entries.some((entry) => entry?.isDirectory)) {
    const list = Array.from(data.files)
    if (items.length && items.length !== list.length)
      throw new ReviewError('Incomplete drop. Please choose a folder instead.')
    return fromPicker(list)
  }
  if (entries.some((entry) => !entry))
    throw new ReviewError('A dropped item could not be read. Choose a folder instead.')
  const single = entries.length === 1
  const files: InputFile[] = []
  async function walk(entry: Entry, path: string, depth: number): Promise<void> {
    signal.throwIfAborted()
    checkName(entry.name)
    if (depth > MAX_DEPTH || files.length >= MAX_FILES)
      throw new ReviewError('Folder exceeds the limit of 1,500 files or 40 levels.')
    if (entry.isFile) {
      files.push({ path: normalize(path), file: await readFile(entry) })
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      while (true) {
        const batch = await new Promise<Entry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        )
        if (!batch.length) break
        for (const child of batch)
          await walk(child, path ? path + '/' + child.name : child.name, depth + 1)
      }
    } else throw new ReviewError('Unsupported item in folder.')
  }
  for (const entry of entries) if (entry) await walk(entry, single ? '' : entry.name, 0)
  return validate({
    name: single ? normalize(entries[0]!.name) : 'Dropped files',
    files,
    sample: false,
    flat: false,
  })
}
