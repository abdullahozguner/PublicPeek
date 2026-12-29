import { useLayoutEffect, useRef, useState } from 'react'
import {
  FileUp,
  FlaskConical,
  GitBranch,
  LockKeyhole,
  RotateCcw,
  TriangleAlert,
  FileJson,
  LoaderCircle,
  ChevronDown,
  EyeOff,
} from 'lucide-react'
import demo from '../docs/m2.1/demo.json'
import limited from '../docs/m2.1/limited.json'
import { messages } from '../history/schema'
import { decodeReport, maxReportBytes, supportedVersions, type HistoryReport } from './historyReport'
import { Modal } from './Modal'
import { HistoryArt } from './HistoryArt'
import { retrySnapshot } from './fileRead'
import { Coverage, HistoryFindings } from './HistoryFindings'

// Run the archived reports through the exact same boundary as a selected JSON file.
const example = (value: unknown) => decodeReport(new TextEncoder().encode(JSON.stringify(value)))
const examples = {
  after: example(demo.after),
  control: example(demo.control),
  limited: example(limited),
}
const labels = { after: 'After deletion', control: 'Control', limited: 'Limited scan' }
type Scene = keyof typeof examples
export type ReportState = Scene | HistoryReport | 'invalid' | 'oversize'

function Explanation({ report, scene }: { report: HistoryReport; scene?: Scene }) {
  const { codes, status, limit, commitsExamined } = report
  if (status === 'incomplete' || status === 'error') {
    const partial = status === 'incomplete'
    const limited = codes.includes('commitLimit')
    return (
      <div className="report-story warning" role="alert">
        <TriangleAlert />
        <div>
          <h3>{partial ? 'History check incomplete' : 'History check unavailable'}</h3>
          {limited && (
            <p>
              {limit === 1 && commitsExamined === 1
                ? 'The 1-commit limit stopped the check at HEAD. Older commits were not examined.'
                : 'The limit of ' +
                  limit.toLocaleString('en-US') +
                  ' commits left earlier history unchecked.'}
            </p>
          )}
          {codes
            .filter((c) => c !== 'commitLimit')
            .map((c) => (
              <p key={c}>{messages[c]}</p>
            ))}
          {partial && (
            <p>
              {scene
                ? 'The older email and deleted file name are still in this history. The check missed both.'
                : 'Earlier addresses and paths may be missing. A zero does not rule them out.'}
            </p>
          )}
        </div>
      </div>
    )
  }
  if (scene)
    return (
      <div className="report-story illustrated">
        <div>
          <h3>Same 10 files, different histories</h3>
          <p>
            {scene === 'after'
              ? 'Sharing the files leaves out a deleted file name and an old email address. Sharing Git history reveals both.'
              : 'The control has identical final files. Both commits use the same noreply address. No sensitive paths matched.'}
          </p>
        </div>
        <HistoryArt scene={scene} />
      </div>
    )
  return (
    <div className="report-story">
      {status === 'empty' ? (
        <div>
          <h3>No commits at HEAD</h3>
          <p>
            The selected branch had no commits when the report was created. Other branches may have
            history.
          </p>
        </div>
      ) : (
        <div>
          <h3>Local history check complete</h3>
          <p>
            {report.historyIncludingHead?.otherAddressesAbsentFromHead ||
            report.historyIncludingHead?.githubNoreplyAddressesAbsentFromHead ||
            report.historyIncludingHead?.sensitivePathsAbsentFromHead
              ? 'The report found earlier details missing from the latest commit. Review the original history before sharing.'
              : 'The report covers the latest commit (HEAD) and its reachable parents. Review all matches before sharing. The check can miss private information.'}
          </p>
        </div>
      )}
    </div>
  )
}

export function HistoryDialog({
  state,
  onChange,
  close,
}: {
  state: ReportState
  onChange: (state: ReportState) => void
  close: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const active = useRef<FileReader | null>(null)
  const timeout = useRef(0)
  const [pending, setPending] = useState(false)
  const invalid = state === 'invalid' || state === 'oversize'
  const scene = typeof state === 'string' && !invalid ? state : undefined
  const report = scene ? examples[scene] : typeof state === 'object' ? state : undefined
  const imported = typeof state === 'object'
  const instruction = useRef<HTMLDetailsElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  function invalidate() {
    clearTimeout(timeout.current)
    const reader = active.current
    if (reader) {
      active.current = null
      reader.onloadend = null
      if (reader.readyState === FileReader.LOADING) reader.abort()
    }
  }
  useLayoutEffect(() => {
    const panel = scroll.current!
    function reveal(e: Event) {
      const detail = e.target
      if (detail instanceof HTMLDetailsElement && detail.open)
        detail.scrollIntoView({ block: 'nearest' })
    }
    panel.addEventListener('toggle', reveal, true)
    return () => {
      panel.removeEventListener('toggle', reveal, true)
      invalidate()
    }
  }, [])
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
    if (instruction.current) instruction.current.open = false
  }, [state, pending])
  function back() {
    invalidate()
    setPending(false)
    onChange('after')
    action.current?.focus({ preventScroll: true })
  }
  function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.currentTarget.files || [])
    e.currentTarget.value = ''
    if (!files.length) return
    // Revoke the previous result as soon as a selection is made. Canceling
    // the OS picker makes no selection and leaves the current view intact.
    invalidate()
    onChange('after')
    setPending(true)
    const reader = new FileReader()
    active.current = reader
    function finish(value: ReportState) {
      if (active.current !== reader) return
      invalidate()
      setPending(false)
      onChange(value)
      action.current?.focus({ preventScroll: true })
    }
    if (files.length !== 1 || !files[0].size) return finish('invalid')
    const file = files[0]
    if (file.size > maxReportBytes) return finish('oversize')
    timeout.current = window.setTimeout(() => finish('invalid'), 10000)
    let attempts = 0
    function read() {
      attempts++
      try {
        reader.readAsArrayBuffer(file.slice(0, maxReportBytes + 1))
      } catch {
        finish('invalid')
      }
    }
    reader.onloadend = () => {
      if (active.current !== reader) return
      if (retrySnapshot(file, reader.error, attempts)) return read()
      if (reader.error || !(reader.result instanceof ArrayBuffer)) return finish('invalid')
      const bytes = new Uint8Array(reader.result)
      try {
        finish(bytes.length === file.size ? decodeReport(bytes) : 'invalid')
      } catch {
        finish('invalid')
      } finally {
        bytes.fill(0)
      }
    }
    read()
  }
  return (
    <Modal
      title="Git history report"
      className="history-dialog"
      close={close}
      emblem={
        <span className="history-emblem">
          <GitBranch />
        </span>
      }
      toolbar={
        <button ref={action} className="btn report-picker" onClick={() => picker.current?.click()}>
          <FileUp />
          {imported || pending ? 'Replace JSON' : 'Import JSON'}
        </button>
      }
    >
      <input
        ref={picker}
        type="file"
        hidden
        accept=".json,application/json"
        aria-label="Choose one redacted report"
        onChange={picked}
      />
      <div className="report-scroll" ref={scroll}>
        <div className="report-source">
          {scene && !pending ? (
            <>
              <span>
                <FlaskConical />
                Synthetic examples
              </span>
              <div role="group" aria-label="Synthetic Git histories" className="report-options">
                {(['after', 'control', 'limited'] as const).map((key) => (
                  <button key={key} aria-pressed={scene === key} onClick={() => onChange(key)}>
                    {labels[key]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <span>
                <FileJson />
                {pending ? 'Reading locally…' : invalid ? 'No report loaded' : 'Imported report'}
              </span>
              <button className="link report-reset" onClick={back}>
                <RotateCcw />
                {pending ? 'Cancel' : invalid ? 'View examples' : 'Reset report'}
              </button>
            </>
          )}
        </div>
        {pending ? (
          <p className="report-reading" role="status">
            <LoaderCircle className="spinner" />
            Checking report format…
          </p>
        ) : !report ? (
          <div className="report-story warning" role="alert">
            <TriangleAlert />
            <div>
              <h3>{state === 'oversize' ? 'Report exceeds 64 KiB' : 'Could not open this report'}</h3>
              <p>
                Choose one unedited schema 1 JSON report from PublicPeek CLI {supportedVersions}. No
                imported result is in memory.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div aria-live={report.codes.length ? undefined : 'polite'} aria-atomic="true">
              <Explanation report={report} scene={scene} />
              {imported && (
                <p className="report-origin">
                  Source and date unverified. This report may be out of date or from a different project.
                </p>
              )}
            </div>
            <HistoryFindings report={report} />
            <div className="report-limits">
              <EyeOff />
              <p>GitHub visibility is unknown. No report can prove it’s safe to share.</p>
            </div>
            <Coverage key={scene || 'imported'} report={report} />
          </>
        )}
        <details className="report-details" ref={instruction}>
          <summary>
            How to import a report <ChevronDown />
          </summary>
          <div>
            {import.meta.env.MODE === 'offline' ? (
              <p>
                Choose <b>Import JSON</b> and select after.json from the extracted examples. Use{' '}
                <b>Replace JSON</b> to compare before.json, control.json and limited.json, one at a time.
                The preview needs no Git installation.
              </p>
            ) : (
              <>
                <p>
                  From the PublicPeek source directory, use Node.js 24.12+ and Git 2.45+ to check a
                  trusted repository. Replace the example path and use a new output file outside that
                  repository.
                </p>
                <code>node history/cli.ts --json "../my-project" &gt; ../report.json</code>
                <p>
                  Use a UTF-8 shell. Select a single schema 1 JSON file from CLI {supportedVersions} (up
                  to 64 KiB). The browser cannot run Git, verify the report or associate it with a
                  folder.
                </p>
              </>
            )}
            <p>
              Closing this view keeps the report in memory. Choose <b>Reset report</b>, reset the project
              or reload to clear it.
              {import.meta.env.MODE !== 'offline' && ' Opening another project also clears the report.'}
            </p>
          </div>
        </details>
      </div>
      <div className="report-footer">
        <LockKeyhole />
        <span>
          {import.meta.env.MODE === 'offline'
            ? 'Offline preview · Use synthetic reports only.'
            : 'Local only · Kept out of project files, AI text and ZIPs.'}
        </span>
      </div>
    </Modal>
  )
}
