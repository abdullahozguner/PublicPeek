import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Copy,
  Eraser,
  FlaskConical,
  LockKeyhole,
  ScanText,
} from 'lucide-react'
import { Modal } from './Modal'
import { maskPaste, sampleLog, type PastePreview } from './paste'
import './paste.css'

export function PasteDialog({ close }: { close: () => void }) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<PastePreview>()
  const [error, setError] = useState('')
  const [approved, setApproved] = useState(false)
  const [copy, setCopy] = useState<'idle' | 'writing' | 'copied' | 'manual'>('idle')
  const area = useRef<HTMLTextAreaElement>(null)
  const busy = copy === 'writing'
  useLayoutEffect(() => {
    area.current?.focus()
  }, [result])
  function edit(value: string) {
    setInput(value)
    setApproved(false)
    setResult(undefined)
    setError('')
    setCopy('idle')
  }
  function scan() {
    const value = maskPaste(input)
    if ('error' in value) {
      setError(value.error)
      return
    }
    setError('')
    setResult(value)
  }
  async function write() {
    if (!approved || !result || busy) return
    setCopy('writing')
    try {
      await navigator.clipboard.writeText(result.output)
      setCopy('copied')
    } catch {
      setCopy('manual')
      area.current?.focus()
      area.current?.select()
    }
  }
  return (
    <Modal title="Paste & Mask" emblem={<ClipboardPaste />} className="paste-dialog" close={close}>
      <div className="dialog-scroll paste-body">
        <div className="paste-head">
          <label htmlFor="snippet">{result ? 'Copy preview' : 'Original text'}</label>
          {input ? (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                edit('')
                area.current?.focus()
              }}
            >
              <Eraser />
              Clear
            </button>
          ) : (
            <button
              className="link"
              onClick={() => {
                edit(sampleLog)
                area.current?.focus()
              }}
            >
              <FlaskConical />
              Try example
            </button>
          )}
        </div>
        <textarea
          id="snippet"
          ref={area}
          key={result ? 'review' : 'input'}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          translate="no"
          aria-describedby="paste-hint"
          placeholder={'Paste a terminal error, log or code snippet here…'}
          readOnly={!!result}
          value={result ? result.output : input}
          onChange={(e) => edit(e.currentTarget.value)}
          onDrop={(e) => e.preventDefault()}
        />
        {error && (
          <div className="paste-error" role="alert">
            {error}
          </div>
        )}
        {result ? (
          <>
            <div className="paste-summary" role="status">
              <strong>
                {result.hidden === 0
                  ? 'No matches found'
                  : result.hidden + ' ' + (result.hidden === 1 ? 'line' : 'lines') + ' masked'}
              </strong>
              {result.categories.map((v) => (
                <span key={v}>{v}</span>
              ))}
            </div>
            <p id="paste-hint">
              Only the preview above will be copied. Checks can miss secrets. Edit the original to remove
              anything else.
            </p>
            <label className="paste-confirm">
              <input
                type="checkbox"
                checked={approved}
                disabled={busy}
                onChange={(e) => {
                  setApproved(e.target.checked)
                  setCopy('idle')
                }}
              />
              I reviewed the text above
            </label>
          </>
        ) : (
          <>
            <p id="paste-hint">
              Up to 64 KiB. Matching lines are hidden in the preview. A private note, private key or
              wrapped secret can hide the whole excerpt.
            </p>
            <div className="paste-local">
              <LockKeyhole />
              Stays in this tab. Separate from files and ZIPs.
            </div>
          </>
        )}
      </div>
      <div className="paste-actions">
        {result ? (
          <>
            <div className="paste-status" role="status">
              {copy === 'manual'
                ? 'Clipboard unavailable. Copy the selected preview manually.'
                : copy === 'copied'
                  ? 'Preview copied. Your device may keep clipboard history.'
                  : ''}
            </div>
            <button className="btn" disabled={busy} onClick={() => edit(input)}>
              <ArrowLeft />
              Edit input
            </button>
            <button className="btn primary" disabled={!approved || busy} onClick={write}>
              {copy === 'copied' ? <Check /> : <Copy />}
              {busy ? 'Copying…' : 'Copy preview'}
            </button>
          </>
        ) : (
          <>
            <span>Closing clears this text.</span>
            <button className="btn primary" disabled={!input.trim()} onClick={scan}>
              <ScanText />
              Review text
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
