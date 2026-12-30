import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ClipboardPaste,
  LockKeyhole,
  ChevronDown,
  Moon,
  Sun,
  RotateCcw,
  FolderOpen,
  FlaskConical,
  Files,
  FolderInput,
  LoaderCircle,
  TriangleAlert,
  CircleDashed,
  CircleMinus,
  CircleCheck,
  X,
  PackageOpen,
  GitBranch,
} from 'lucide-react'
import logo from './logo.svg?inline'
import Analyzer from './worker?worker&inline'
import type { Job, Result } from './worker'
import { ReviewError } from './paths'
import { fromPicker, fromDrop, type Project } from './imports'
import { displayPath, fileLabel, type Snapshot } from './scan'
import { defaults, needsReview, summary } from './model'
import { sample as sampleProject } from './sample'
import { FileTree } from './FileTree'
import { Inspector, Preview } from './Preview'
import { SourceLink, About, ReviewDialog, type Action } from './Dialogs'
import { PasteDialog } from './PasteDialog'
import { Modal } from './Modal'
import { HistoryDialog, type ReportState } from './HistoryDialog'
import { version } from '../package.json'
import './style.css'
import './review.css'
import './history.css'

type Session = { name: string; sample: boolean; flat: boolean; files: Snapshot[] }
type Dialog = Action | 'privacy' | 'reset' | 'history' | 'paste' | null
const standalone = import.meta.env.MODE === 'offline'
function App() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [session, setSession] = useState<Session | null>(null)
  const [chosen, setChosen] = useState(new Set<string>())
  const [focus, setFocus] = useState<Snapshot>()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [report, setReport] = useState<ReportState>('after')
  const [error, setError] = useState('')
  // Keep reset-screen controls out of the tab order while the initial sample loads.
  const [busy, setBusy] = useState('Loading sample project…')
  const [showTip, setShowTip] = useState(true)
  const [drag, setDrag] = useState(false)
  const [detail, setDetail] = useState(false)
  const [menu, setMenu] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const folder = useRef<HTMLInputElement>(null),
    multi = useRef<HTMLInputElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const worker = useRef<Worker | null>(null)
  const controller = useRef<AbortController | null>(null)
  const downloadUrl = useRef('')
  const timer = useRef(0)
  function endDownload() {
    clearTimeout(timer.current)
    if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current)
    downloadUrl.current = ''
  }
  function cancel() {
    controller.current?.abort()
    controller.current = null
    worker.current?.terminate()
    worker.current = null
    setBusy('')
  }
  function reset() {
    cancel()
    endDownload()
    // Discard mutable buffers immediately, even before the next garbage collection.
    session?.files.forEach((f) => f.bytes.fill(0))
    setSession(null)
    setFocus(undefined)
    setChosen(new Set())
    setReport('after')
    setDialog(null)
    setDrag(false)
    setMenu(false)
    setDownloaded(false)
    setError('')
    setDetail(false)
    if (folder.current) folder.current.value = ''
    if (multi.current) multi.current.value = ''
  }
  function fail(message: string) {
    cancel()
    setError(message)
  }
  function run(job: Job, done: (result: Result) => void, isSample = false) {
    const message =
      'files' in job
        ? 'Could not read the entire project. Choose a readable folder and try again.'
        : 'Could not create the complete ZIP. Nothing was downloaded.'
    try {
      const w = new Analyzer()
      worker.current = w
      w.onerror = (e) => {
        e.preventDefault()
        if (worker.current === w) fail(message)
      }
      w.onmessageerror = () => {
        if (worker.current === w) fail(message)
      }
      w.onmessage = ({ data }: MessageEvent<Result>) => {
        if (worker.current !== w) return
        if ('progress' in data && 'files' in job) {
          if (!isSample) setBusy('Checking files · ' + data.progress + ' of ' + job.files.length)
          return
        }
        cancel()
        if ('error' in data) {
          fail(message)
          return
        }
        try {
          done(data)
        } catch {
          fail(message)
        }
      }
      w.postMessage(job)
    } catch {
      fail(message)
    }
  }
  async function load(
    read: (signal: AbortSignal) => Project | Promise<Project>,
    startDialog: 'history' | 'paste' | null = null,
  ) {
    reset()
    setBusy(read === sampleProject ? 'Loading sample project…' : 'Reading files…')
    const control = (controller.current = new AbortController())
    try {
      const { files, name, flat, sample } = await read(control.signal)
      if (control.signal.aborted) return
      // Some file:// worker contexts cannot read File blobs. Only the built-in
      // sample can enter the standalone project flow. Send its bytes instead.
      if (standalone && !sample) throw new Error()
      const inputs = standalone
        ? await Promise.all(
            files.map(async ({ path, simulated, file }) => ({
              path,
              simulated,
              sampleBytes: await file.arrayBuffer(),
            })),
          )
        : files
      if (control.signal.aborted) return
      run(
        { files: inputs },
        (result) => {
          if (!('files' in result) || result.files.length !== files.length) throw new Error()
          const scanned = result.files
          setFocus(scanned.find((f) => f.findings.length) || scanned[0])
          setChosen(defaults(scanned))
          setSession({ name, flat, sample, files: scanned })
          if (startDialog) setDialog(startDialog)
        },
        sample,
      )
    } catch (err) {
      if (!control.signal.aborted)
        fail(
          err instanceof ReviewError
            ? err.message
            : 'Unable to read this folder. Try the file picker instead.',
        )
    }
  }
  function demo() {
    void load(sampleProject)
  }
  function pick(many = false) {
    if (menu) more.current?.focus()
    setMenu(false)
    ;(many ? multi : folder).current?.click()
  }
  function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length) void load(() => fromPicker(files))
  }
  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '')
    function dismiss(e: Event) {
      if (!popup.current?.contains(e.target as Node)) setMenu(false)
    }
    function keyboard(e: KeyboardEvent) {
      if (e.key === 'Escape' && more.current?.getAttribute('aria-expanded') === 'true') {
        more.current.focus()
        setMenu(false)
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', keyboard)
    void load(sampleProject, location.hash === '#paste' ? 'paste' : standalone ? 'history' : null)
    return () => {
      cancel()
      endDownload()
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', keyboard)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  const stats = session && summary(session.files, chosen)
  function toggle(f: Snapshot, reviewed = false) {
    if (f.status === 'git') return
    const next = new Set(chosen)
    if (next.has(f.path)) next.delete(f.path)
    else if (needsReview(f) && !reviewed) {
      setFocus(f)
      setDialog('include')
      return
    } else next.add(f.path)
    setChosen(next)
    setFocus(f)
    setDialog(null)
    setDownloaded(false)
  }
  function download() {
    if (!stats || !chosen.size) return
    setBusy('Preparing reviewed ZIP…')
    setDialog(null)
    setError('')
    endDownload()
    run({ selected: stats.selected, paths: [...chosen] }, (data) => {
      if (!('zip' in data)) throw new Error()
      downloadUrl.current = URL.createObjectURL(new Blob([data.zip], { type: 'application/zip' }))
      const a = document.createElement('a')
      a.href = downloadUrl.current
      a.download = 'publicpeek-reviewed.zip'
      a.click()
      setDownloaded(true)
      timer.current = window.setTimeout(() => {
        endDownload()
        setDownloaded(false)
      }, 4000)
    })
  }
  function close() {
    setDialog(null)
  }
  function inspect(f: Snapshot) {
    setFocus(f)
    setDetail(true)
    if (matchMedia('(max-width: 800px)').matches)
      requestAnimationFrame(() => {
        const panel = document.getElementById('inspection')
        panel?.focus({ preventScroll: true })
        panel?.scrollIntoView({ block: 'nearest' })
      })
  }
  const paste = (
    <button className="btn paste-trigger" onClick={() => setDialog('paste')}>
      <ClipboardPaste />
      Paste &amp; Mask
    </button>
  )
  const picker = !standalone && (
    <div
      className="picker"
      ref={popup}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(false)
      }}
    >
      <button className="btn" onClick={() => pick()}>
        <FolderOpen />
        Choose folder
      </button>
      <button
        ref={more}
        className="btn"
        aria-label="More import options"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        <ChevronDown />
      </button>
      {menu && (
        <div className="menu">
          <button onClick={() => pick(true)}>
            <Files />
            Choose files
          </button>
          {session && (
            <button onClick={demo}>
              <FlaskConical />
              Try sample
            </button>
          )}
        </div>
      )}
    </div>
  )
  return (
    <div
      className="app"
      onDragEnter={(e) => e.preventDefault()}
      onDragOver={(e) => {
        e.preventDefault()
        if (!standalone && !dialog && !busy && e.dataTransfer.types.includes('Files')) {
          e.dataTransfer.dropEffect = 'copy'
          setDrag(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (!standalone && !dialog && !busy && e.dataTransfer.types.includes('Files'))
          void load((signal) => fromDrop(e.dataTransfer, signal))
      }}
    >
      {!standalone && (
        <>
          <input type="file" hidden multiple ref={folder} onChange={picked} aria-label="Folder picker" />
          <input type="file" hidden multiple ref={multi} onChange={picked} aria-label="File picker" />
        </>
      )}
      <header inert={!!busy}>
        <div className="wrap bar">
          <div className="brand">
            <img src={logo} width="34" height="34" alt="" />
            PublicPeek <span>v{version}</span>
          </div>
          <div className="tools">
            <button className="privacy" onClick={() => setDialog('privacy')}>
              <LockKeyhole />
              Local only
            </button>
            <span className="separator" />
            {!standalone && <SourceLink icon />}
            <button
              className="icon"
              aria-label={'Switch to ' + (dark ? 'light' : 'dark') + ' theme'}
              title="Switch theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {(session || busy || report !== 'after') && (
              <button
                className="reset"
                aria-label="Reset"
                onClick={() => (busy ? reset() : setDialog('reset'))}
              >
                <RotateCcw />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="wrap" inert={!!busy}>
        {error && (
          <div className="notice error" role="alert">
            <TriangleAlert />
            {error}
            <button aria-label="Dismiss error" onClick={() => setError('')}>
              <X />
            </button>
          </div>
        )}
        {session && focus && stats ? (
          <>
            <div className="project">
              <div>
                <h1>
                  <span className="cut" title={displayPath(session.name)}>
                    {displayPath(session.name)}
                  </span>
                  {session.sample && (
                    <span className="sample">
                      <FlaskConical />
                      {standalone ? 'Offline sample' : 'Sample project'}
                    </span>
                  )}
                </h1>
                <div className="stats" aria-live="polite">
                  <span>
                    <CircleCheck className="green" />
                    {chosen.size} included
                  </span>
                  <span>
                    <CircleMinus />
                    {stats.excluded} excluded
                  </span>
                  <span>
                    <TriangleAlert className="gold" />
                    {stats.totalFindings} {stats.totalFindings === 1 ? 'finding' : 'findings'}
                    {stats.totalFindings > 0 && ' (' + stats.findings + ' in ZIP)'}
                  </span>
                  <span>
                    <CircleDashed />
                    {stats.unscanned.length} unscanned
                    {stats.unscanned.length > 0 && ' (' + stats.selectedUnscanned.length + ' in ZIP)'}
                  </span>
                </div>
              </div>
              <div className="project-actions">
                {paste}
                {picker}
                <button
                  className="btn primary"
                  disabled={!chosen.size || !!busy}
                  onClick={() => setDialog('download')}
                >
                  Review ZIP <ArrowRight />
                </button>
              </div>
            </div>
            {session.sample && showTip && (
              <div className="sample-tip">
                <span>
                  Uncheck a file, then open <strong>Review ZIP</strong>.
                </span>
                <button
                  aria-label="Dismiss sample tip"
                  className="icon"
                  onClick={() => setShowTip(false)}
                >
                  <X />
                </button>
              </div>
            )}
            {session.flat && (
              <div className="notice">
                <Files />
                Relative paths unavailable. Only file names will be used. Use Choose folder to preserve
                the directory structure.
              </div>
            )}
            <div className={'workspace ' + (detail ? 'show-detail' : 'show-files')}>
              <div className="mobile-tabs" aria-label="Project views" role="group">
                <button aria-pressed={!detail} onClick={() => setDetail(false)}>
                  <Files />
                  Files <span>{chosen.size} included</span>
                </button>
                <button aria-pressed={detail} onClick={() => inspect(focus)}>
                  Inspect <span className="cut">{fileLabel(focus).split('/').at(-1)}</span>
                </button>
              </div>
              <FileTree
                files={session.files}
                chosen={chosen}
                focus={focus}
                toggle={toggle}
                inspect={inspect}
                pick={standalone ? undefined : () => pick(true)}
                select={(restore) => {
                  setChosen(restore ? defaults(session.files) : new Set())
                  setDownloaded(false)
                }}
              />
              <Preview
                files={session.files}
                chosen={chosen}
                sample={session.sample}
                open={setDialog}
                hasReport={typeof report === 'object'}
              />
              <Inspector
                key={focus.path}
                file={focus}
                sample={session.sample}
                included={chosen.has(focus.path)}
                toggle={() => toggle(focus)}
                back={() => {
                  setDetail(false)
                  requestAnimationFrame(() =>
                    document.querySelector<HTMLButtonElement>('.active .file')?.focus(),
                  )
                }}
              />
            </div>
            <footer>
              <span>
                <LockKeyhole />
                Files stay in this browser.
              </span>
              <span>Findings are hints. Review originals before sharing.</span>
            </footer>
          </>
        ) : (
          !busy && (
            <section className="empty panel">
              <PackageOpen />
              <h1>{standalone ? 'Offline preview' : 'Review a project'}</h1>
              <p>
                {standalone
                  ? 'Explore the synthetic project or a redacted Git history report.'
                  : 'Drop a folder here to see what you’re about to share.'}
              </p>
              <div className="project-actions">
                {paste}
                {picker}
                <button className="btn" onClick={demo}>
                  <FlaskConical />
                  Try sample
                </button>
              </div>
              {!standalone && <p>Local only · Up to 1,500 files and 32 MiB</p>}
              <button className="link open-history" onClick={() => setDialog('history')}>
                <GitBranch /> View Git history report <ArrowRight />
              </button>
              {typeof report === 'object' && <p className="in-memory">Separate report in memory</p>}
            </section>
          )
        )}
      </main>
      {drag && (
        <div className="overlay" style={{ pointerEvents: 'none' }}>
          <FolderInput />
          Drop to open a new project
        </div>
      )}
      {busy && (
        <div className="overlay" role="status">
          <LoaderCircle className="spinner" />
          {busy}
          <button className="btn" onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
      {downloaded && (
        <div role="status" className="toast">
          <CircleCheck />
          ZIP download started
        </div>
      )}
      {dialog === 'paste' ? (
        <PasteDialog close={close} />
      ) : dialog === 'privacy' ? (
        <About close={close} />
      ) : dialog === 'history' ? (
        <HistoryDialog state={report} onChange={setReport} close={close} />
      ) : dialog === 'reset' ? (
        <Modal title="Reset project?" close={close}>
          <div className="dialog-scroll">
            <p>
              This clears your files, report, findings and selections from memory. Originals and previous
              downloads remain on your device.
            </p>
          </div>
          <div className="actions">
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button
              className="btn primary"
              onClick={() => {
                reset()
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLButtonElement>(
                      standalone ? '.empty .project-actions button' : '.empty .picker button',
                    )
                    ?.focus(),
                )
              }}
            >
              Reset project
            </button>
          </div>
        </Modal>
      ) : dialog && focus && session ? (
        <ReviewDialog
          action={dialog}
          file={focus}
          files={session.files}
          chosen={chosen}
          sample={session.sample}
          close={close}
          include={() => toggle(focus, true)}
          change={(entry, included) => {
            if (entry.status === 'git') return
            setChosen((current) => {
              const updated = new Set(current)
              if (included) updated.add(entry.path)
              else updated.delete(entry.path)
              return updated
            })
            setDownloaded(false)
          }}
          download={download}
          review={() => setDialog('download')}
        />
      ) : null}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
