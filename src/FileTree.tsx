import { useState, useLayoutEffect, useRef, useMemo } from 'react'
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Search,
  X,
  TriangleAlert,
  CircleDashed,
  LockKeyhole,
  Check,
  ListFilter,
  FolderInput,
} from 'lucide-react'
import { displayPath, fileLabel, type Snapshot } from './scan'
import { unscanned, type Selection } from './model'
import { FileIcon } from './Icons'

type Branch = { name: string; path: string; dirs: Map<string, Branch>; leaves: Snapshot[] }
function branch(name = '', path = ''): Branch {
  return { name, path, dirs: new Map(), leaves: [] }
}
function buildTree(files: Snapshot[]) {
  const root = branch()
  for (const file of files) {
    let dir = root
    for (const part of file.path.split('/').slice(0, -1)) {
      if (!dir.dirs.has(part)) dir.dirs.set(part, branch(part, dir.path + '/' + part))
      dir = dir.dirs.get(part)!
    }
    dir.leaves.push(file)
  }
  return root
}
const filters = ['All files', 'Included', 'Excluded', 'With findings', 'Unscanned'] as const
export function FileTree({
  files,
  chosen,
  focus,
  toggle,
  inspect,
  pick,
  select,
}: {
  files: Snapshot[]
  chosen: Selection
  focus: Snapshot
  toggle: (file: Snapshot) => void
  inspect: (file: Snapshot) => void
  pick?: () => void
  select: (restore: boolean) => void
}) {
  const [closed, setClosed] = useState(new Set<string>())
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof filters)[number]>('All files')
  const search = useRef<HTMLInputElement>(null)
  const details = useRef<HTMLDetailsElement>(null)
  function finishFilter() {
    details.current!.open = false
    details.current!.querySelector('summary')?.focus()
  }
  // Install the keyboard shortcut before the first interactive frame.
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === '/' && document.activeElement !== search.current && search.current?.offsetWidth) {
        e.preventDefault()
        search.current.focus()
      }
      if (e.key === 'Escape' && details.current?.open) finishFilter()
    }
    function hide(e: Event) {
      if (!details.current?.contains(e.target as Node)) details.current!.open = false
    }
    document.addEventListener('keydown', shortcut)
    document.addEventListener('pointerdown', hide)
    return () => {
      document.removeEventListener('keydown', shortcut)
      document.removeEventListener('pointerdown', hide)
    }
  }, [])
  const visible = useMemo(
    () =>
      files.filter(
        (f) =>
          fileLabel(f).toLowerCase().includes(query.toLowerCase().trim()) &&
          (filter === 'All files' ||
            (filter === 'Included' && chosen.has(f.path)) ||
            (filter === 'Excluded' && !chosen.has(f.path)) ||
            (filter === 'With findings' && f.findings.length) ||
            (filter === 'Unscanned' && unscanned(f))),
      ),
    [query, files, filter, chosen],
  )
  const root = useMemo(() => buildTree(visible), [visible])
  function render(dir: Branch, depth: number): React.ReactNode {
    const style = { paddingLeft: 10 + Math.min(depth, 5) * 19 }
    return (
      <>
        {[...dir.dirs.values()].map((child) => {
          const expanded = !closed.has(child.path)
          return (
            <div key={child.path}>
              <button
                className="folder row"
                style={style}
                aria-expanded={expanded}
                onClick={() => {
                  const next = new Set(closed)
                  if (expanded) next.add(child.path)
                  else next.delete(child.path)
                  setClosed(next)
                }}
              >
                <ChevronRight className={expanded ? 'down' : ''} />
                {expanded ? <FolderOpen /> : <Folder />}
                <span className="cut">{displayPath(child.name)}</span>
              </button>
              {expanded && render(child, depth + 1)}
            </div>
          )
        })}
        {dir.leaves.map((f) => {
          const name = fileLabel(f)
          const included = chosen.has(f.path)
          return (
            <div key={f.path} style={style} className={'leaf row ' + (focus === f ? 'active' : '')}>
              <label className="tick">
                <input
                  aria-label={'Include ' + name}
                  type="checkbox"
                  checked={included}
                  disabled={f.status === 'git'}
                  onChange={() => toggle(f)}
                />
                <span>
                  <Check />
                </span>
              </label>
              <button
                aria-current={focus === f ? 'true' : undefined}
                className="file"
                title={name}
                onClick={() => inspect(f)}
              >
                <FileIcon path={f.path} />
                <span className="cut">{name.split('/').at(-1)}</span>
                {f.status === 'git' ? (
                  <LockKeyhole aria-label="Git metadata" />
                ) : unscanned(f) ? (
                  <span className="indicator muted">
                    <CircleDashed />
                    Unscanned
                  </span>
                ) : f.findings.length > 0 ? (
                  <span className="indicator" title="Findings">
                    <TriangleAlert />
                    {f.findings.length}
                    <span className="sr"> findings</span>
                  </span>
                ) : null}
              </button>
            </div>
          )
        })}
      </>
    )
  }
  return (
    <aside className="panel tree" aria-label="Project files">
      <div className="tree-top">
        <h2>
          Project files <span className="badge">{files.length}</span>
        </h2>
        <details
          ref={details}
          className="filter"
          onBlur={(e) => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
              e.currentTarget.open = false
          }}
        >
          <summary aria-label="Filter files" title="Filter files and manage selection">
            <ListFilter />
          </summary>
          <div className="menu">
            {filters.map((label) => (
              <button
                key={label}
                onClick={() => {
                  setFilter(label)
                  setClosed(new Set())
                  finishFilter()
                }}
              >
                {label}
                {label === filter && <Check />}
              </button>
            ))}
            <hr />
            <button
              disabled={!chosen.size}
              onClick={() => {
                select(false)
                finishFilter()
              }}
            >
              Exclude all files
            </button>
            <button
              onClick={() => {
                select(true)
                finishFilter()
              }}
            >
              Restore defaults
            </button>
          </div>
        </details>
      </div>
      <div className="search">
        <Search />
        <input
          aria-label="Search files"
          ref={search}
          type="text"
          autoComplete="off"
          spellCheck="false"
          placeholder="Search files..."
          value={query}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('')
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setClosed(new Set())
          }}
        />
        {query ? (
          <button
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              search.current?.focus()
            }}
          >
            <X />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </div>
      {filter !== 'All files' && (
        <button className="filter-tag" onClick={() => setFilter('All files')}>
          {filter} · {visible.length} <X />
        </button>
      )}
      <div
        className="file-list"
        onKeyDown={(e) => {
          if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
            const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
            const i = rows.indexOf(e.target as HTMLButtonElement)
            if (i < 0) return
            e.preventDefault()
            rows[
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? rows.length - 1
                  : i + (e.key === 'ArrowUp' ? -1 : 1)
            ]?.focus()
          }
        }}
      >
        {render(root, 0)}
        {!visible.length && (
          <div className="empty-list">
            No matching files.
            <button
              className="link"
              onClick={() => {
                setQuery('')
                setFilter('All files')
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      {pick && (
        <button className="drop-hint" onClick={pick}>
          <FolderInput />
          Drop a folder or browse files
        </button>
      )}
    </aside>
  )
}
