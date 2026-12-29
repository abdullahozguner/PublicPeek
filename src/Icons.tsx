import {
  Atom,
  Braces,
  File,
  FileCode2,
  FileImage,
  FileLock2,
  FileText,
  GitBranch,
  Hash,
  NotebookPen,
} from 'lucide-react'
export function FileIcon({ path }: { path: string }) {
  const name = path.split('/').at(-1)!.toLowerCase()
  const ext = name.split('.').pop()!
  if (name.startsWith('.env')) return <FileLock2 className="gold" />
  if (name === '.gitignore') return <GitBranch className="coral" />
  if (name === 'readme.md') return <FileText className="blue" />
  if (ext === 'md') return <NotebookPen className="purple" />
  if (ext === 'json') return <Braces className="gold" />
  if (['tsx', 'jsx'].includes(ext)) return <Atom className="sky" />
  if (ext === 'ts' || ext === 'js')
    return <span className={'filetag ' + (ext === 'ts' ? 'blue' : 'gold')}>{ext.toUpperCase()}</span>
  if (ext === 'css') return <Hash className="purple" />
  if (ext === 'html') return <FileCode2 className="coral" />
  if (['png', 'jpg', 'webp', 'svg', 'gif'].includes(ext)) return <FileImage className="green" />
  return <File />
}
