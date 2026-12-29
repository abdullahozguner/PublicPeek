import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  GitBranch,
  KeyRound,
  AtSign,
  FileLock2,
  NotebookPen,
  FolderSearch,
  EyeOff,
  Check,
  Plus,
  Minus,
  FileSearch,
  TriangleAlert,
} from 'lucide-react'
import { PagedText } from './PagedText'
import { Artwork } from './Artwork'
import { FileIcon } from './Icons'
import { rules, statuses, fileLabel, type Snapshot } from './scan'
import { bytes, count, needsReview, summary, type Selection } from './model'

export function SharingNote() {
  return (
    <p className="sharing-note">
      <EyeOff aria-hidden="true" />
      <span>
        AI text masks matches. <strong>ZIP keeps original names and contents.</strong>
      </span>
    </p>
  )
}

export function Preview({
  files,
  chosen,
  sample,
  open,
  hasReport,
}: {
  files: Snapshot[]
  chosen: Selection
  sample: boolean
  hasReport: boolean
  open: (target: 'manifest' | 'text' | 'github' | 'history') => void
}) {
  const { selected, ai, github } = summary(files, chosen)
  const [mode, setMode] = useState(0)
  const targets = [
    {
      title: 'ZIP archive',
      n: selected.length,
      action: 'View manifest',
      note: 'Includes the original bytes of each selected file.',
    },
    {
      title: 'AI text',
      n: ai.length,
      action: 'Preview text',
      note: 'Only selected UTF-8 text. Matches are masked. Nothing is sent.',
    },
    {
      title: 'GitHub',
      n: github.length,
      action: sample ? 'View simulation' : 'Learn why',
      note: sample
        ? 'Fixed sample snapshot. Your selection does not change Git tracking.'
        : 'Folder access cannot establish tracking, ignore rules or history.',
    },
  ]
  const active = targets[mode]
  return (
    <section className="panel compare" aria-label="Sharing comparison">
      <div className="section-title">
        <h2>Share preview</h2>
        <button className="link open-history" onClick={() => open('history')}>
          <GitBranch /> View Git history report <ArrowUpRight />
        </button>
      </div>
      <div className="targets">
        {targets.map(({ title, n }, i) => (
          <button
            key={title}
            className={'target option' + i}
            aria-pressed={mode === i}
            onClick={() => setMode(i)}
          >
            <Artwork type={i} />
            <span className="target-name">{title}</span>
            <span className={'number' + (i === 2 && !sample ? ' unknown' : '')}>
              {i === 2 && !sample ? (
                'Unknown'
              ) : (
                <>
                  {n} <small>{n === 1 ? 'file' : 'files'}</small>
                </>
              )}
            </span>
            <span className="sub">
              {i === 2
                ? sample
                  ? 'Simulation'
                  : 'No Git data'
                : i === 1
                  ? 'Masked text'
                  : 'Original files'}
            </span>
          </button>
        ))}
      </div>
      <div className="sharing-scope">
        <SharingNote />
        <span className="git-note">
          <GitBranch />
          <span>Git history not scanned</span>
          {hasReport && <span className="in-memory">Separate report in memory</span>}
        </span>
      </div>
      <div className="delta" aria-live="polite">
        <span>
          {mode === 2 ? (
            <>
              <CircleHelp />
              {active.note}
            </>
          ) : (
            <>
              <span>
                Before{' '}
                <strong>
                  {mode === 1 ? files.filter((f) => f.status === 'text').length : files.length}
                </strong>
              </span>
              <ArrowRight />
              <span>
                After <strong>{count(active.n)}</strong>
              </span>
            </>
          )}
        </span>
        <button
          className="link preview-action"
          title={active.note}
          onClick={() => open((['manifest', 'text', 'github'] as const)[mode])}
        >
          {active.action}
          <ArrowUpRight />
        </button>
      </div>
    </section>
  )
}

const icons = {
  name: FileLock2,
  credential: KeyRound,
  path: FolderSearch,
  note: NotebookPen,
  email: AtSign,
}
export function Findings({ file }: { file: Snapshot }) {
  return (
    <>
      {file.status !== 'text' && (
        <p className="notice">
          <TriangleAlert />
          {statuses[file.status]}.{' '}
          {file.status === 'git'
            ? 'Contents were never read.'
            : 'No text preview. Review the original outside PublicPeek.'}
        </p>
      )}
      {file.findings.map(({ kind, line, label: field }, index) => {
        const [label, reason, action] = rules[kind]
        const Icon = icons[kind]
        return (
          <div key={index} className="finding">
            <span className="finding-icon">
              <Icon />
            </span>
            <div>
              <div className="finding-heading">
                <h3>{label}</h3>
                <span className="loc">{line ? 'Line ' + line : 'File name'}</span>
              </div>
              <p>
                {reason} <span>{action}</span>
              </p>
              {line && (
                <code className="mask">
                  <EyeOff />
                  {field ? field + '=' : ''}•••••••• <span>Masked</span>
                </code>
              )}
            </div>
          </div>
        )
      })}
    </>
  )
}
export function Inspector({
  file,
  included,
  toggle,
  back,
  sample,
}: {
  file: Snapshot
  included: boolean
  toggle: () => void
  back: () => void
  sample: boolean
}) {
  const [source, setSource] = useState(!needsReview(file))
  const flagged = needsReview(file)
  const name = fileLabel(file)
  return (
    <section className="panel inspector" aria-label="File inspection" id="inspection" tabIndex={-1}>
      <div className="detail-head">
        <div className="filename">
          <FileIcon path={file.path} />
          <h2 title={name}>{name}</h2>
          <span className={'state ' + (included ? 'yes' : '')}>
            {included ? <Check /> : <Minus />}
            {included ? 'Included' : 'Excluded'}
          </span>
        </div>
        {file.status !== 'git' && (
          <button className="btn small" onClick={toggle}>
            {included ? <Minus /> : <Plus />}
            {included ? 'Exclude file' : flagged ? 'Review & include' : 'Include file'}
          </button>
        )}
      </div>
      <div className="tabbar">
        <button aria-pressed={!source} onClick={() => setSource(false)}>
          Findings{' '}
          <span className={'badge ' + (file.findings.length ? 'warn' : '')}>{file.findings.length}</span>
        </button>
        <button aria-pressed={source} onClick={() => setSource(true)}>
          File preview
        </button>
        <span className="meta">{bytes(file.size)}</span>
      </div>
      <div className="contents">
        {source ? (
          file.status === 'text' ? (
            <>
              <div className="caption">
                <EyeOff />
                UTF-8 preview · Detected values are masked
              </div>
              <PagedText text={file.preview || '(Empty file)'} />
            </>
          ) : (
            <p className="notice">{statuses[file.status]}. Preview unavailable.</p>
          )
        ) : flagged ? (
          <Findings file={file} />
        ) : (
          <div className="no-findings">
            <FileSearch />
            <h3>No matches found</h3>
            <p>These checks can miss private information. Review the original before sharing.</p>
          </div>
        )}
      </div>
      <div className="destinations" aria-label="This file in each output">
        {['ZIP', 'AI text', 'GitHub'].map((title, i) => {
          const status =
            i === 2
              ? sample
                ? file.simulated
                  ? 'In simulation'
                  : 'Outside simulation'
                : 'Unknown'
              : !included
                ? 'Excluded'
                : i === 0
                  ? 'Original'
                  : file.status === 'text'
                    ? file.findings.length
                      ? 'Masked'
                      : 'Included'
                    : 'Skipped'
          return (
            <div key={title}>
              <strong>{title}</strong>
              <span>{status}</span>
            </div>
          )
        })}
      </div>
      <button className="link mobile-only" onClick={back}>
        Back to files
      </button>
    </section>
  )
}
