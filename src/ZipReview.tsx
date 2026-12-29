import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CircleDashed, Download, EyeOff, LockKeyhole, Minus, Plus, TriangleAlert } from 'lucide-react'
import { fileLabel, statuses, type Snapshot } from './scan'
import { bytes, count, needsReview, reviewSelection, sizeOf, type Selection } from './model'
import { FileIcon } from './Icons'
import { IncludeReview, Modal } from './Modal'
import { SharingNote } from './Preview'

export type ReviewProps = {
  files: Snapshot[]
  chosen: Selection
  close: () => void
  change: (file: Snapshot, included: boolean) => void
  download: () => void
  review: () => void
}

export function ZipReview({
  files,
  chosen,
  close,
  change,
  download,
  review,
  final,
}: ReviewProps & { final: boolean }) {
  const [showExcluded, setShowExcluded] = useState(false)
  const [pending, setPending] = useState<Snapshot>()
  // Confirmation is valid only for the exact immutable selection the user saw.
  const [approved, setApproved] = useState<Selection>()
  const confirmed = approved === chosen
  const stats = useMemo(() => reviewSelection(files, chosen), [files, chosen])
  const { included, excluded, withFindings, unscanned, affected, both, maskedNames } = stats
  const showing = showExcluded ? excluded : included
  const [feedback, setFeedback] = useState('')
  const scroll = useRef<HTMLDivElement>(null)
  const includedTab = useRef<HTMLButtonElement>(null)
  const excludedTab = useRef<HTMLButtonElement>(null)
  const resumeAt = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (resumeAt.current === null) return
    const controls = scroll.current?.querySelectorAll<HTMLButtonElement>('.revise')
    const index = resumeAt.current
    resumeAt.current = null
    const next = controls?.length ? controls[Math.min(index, controls.length - 1)] : includedTab.current
    next?.focus({ preventScroll: true })
    next?.scrollIntoView({ block: 'nearest' })
  }, [chosen])
  function apply(file: Snapshot) {
    if (file.status === 'git') return
    const buttons = showing.filter((item) => item.status !== 'git')
    resumeAt.current = buttons.indexOf(file)
    setPending(undefined)
    setApproved(undefined)
    setFeedback(
      (showExcluded ? 'Included ' : 'Excluded ') +
        fileLabel(file) +
        (confirmed ? ' · Confirmation cleared' : ''),
    )
    change(file, showExcluded)
  }
  function switchList(excluded: boolean) {
    setShowExcluded(excluded)
    scroll.current?.scrollTo(0, 0)
  }
  function proceed() {
    if (!included.length || pending) return
    if (showExcluded) {
      switchList(false)
      includedTab.current?.focus()
      return
    }
    if (final) {
      if (confirmed) download()
    } else {
      switchList(false)
      includedTab.current?.focus()
      review()
    }
  }

  return (
    <>
      <Modal archive title={final ? 'Review ZIP' : 'ZIP manifest'} close={close}>
        <div className="zip-intro">
          <SharingNote />
          <div className="zip-counts" aria-live="polite" aria-atomic="true">
            {affected > 0 ? (
              <div className="attention">
                <TriangleAlert aria-hidden="true" />
                <div>
                  <strong>
                    {count(affected)} in this ZIP {affected === 1 ? 'needs' : 'need'} attention
                  </strong>
                  <span>
                    {withFindings} with findings <span aria-hidden="true">·</span> {unscanned} unscanned
                    {both > 0 ? ' · ' + both + ' in both groups' : ''}
                  </span>
                </div>
              </div>
            ) : included.length > 0 ? (
              <p className="review-hint">
                No findings in the selected files. Checks can miss sensitive data.
              </p>
            ) : null}
            {maskedNames && (
              <p className="path-warning">
                <EyeOff />
                Masked names will appear in full in the ZIP.
              </p>
            )}
          </div>
        </div>
        <div className="zip-tabs" role="group" aria-label="ZIP file lists">
          <button ref={includedTab} aria-pressed={!showExcluded} onClick={() => switchList(false)}>
            Included <span>{included.length}</span>
          </button>
          <button ref={excludedTab} aria-pressed={showExcluded} onClick={() => switchList(true)}>
            Excluded <span>{excluded.length}</span>
          </button>
          <span className="zip-size">
            <span>{bytes(sizeOf(included))} selected · </span>
            {count(stats.textFiles, 'AI text file')}
          </span>
        </div>
        <div
          className="dialog-scroll zip-list"
          ref={scroll}
          tabIndex={0}
          role="region"
          aria-label={showExcluded ? 'Excluded files' : 'Included files'}
        >
          {showExcluded && excluded.length > 0 && (
            <p className="outside">These files are left out of ZIP and AI text.</p>
          )}
          {!showing.length && (
            <div className="empty-review">
              <h3>{showExcluded ? 'No excluded files' : 'Your ZIP is empty'}</h3>
              {!showExcluded && (
                <>
                  <p>Select at least one file to create a ZIP.</p>
                  <button
                    className="btn small"
                    onClick={() => {
                      switchList(true)
                      excludedTab.current?.focus()
                    }}
                  >
                    View excluded files
                  </button>
                </>
              )}
            </div>
          )}
          <ul>
            {showing.map((f) => {
              const name = fileLabel(f)
              return (
                <li key={f.path} className="zip-row">
                  <FileIcon path={f.path} />
                  <div className="zip-path">
                    <span>{name}</span>
                    {needsReview(f) && (
                      <div className="zip-labels">
                        {f.findings.length > 0 && (
                          <span className="found">
                            <TriangleAlert />
                            {count(f.findings.length, 'finding')}
                          </span>
                        )}
                        {f.status === 'git' ? (
                          <span>
                            <LockKeyhole />
                            Git metadata · Locked
                          </span>
                        ) : f.status !== 'text' ? (
                          <span className="unchecked">
                            <CircleDashed />
                            {statuses[f.status]}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                  <span className="entry-size">{bytes(f.size)}</span>
                  {f.status !== 'git' ? (
                    <button
                      className="revise"
                      aria-label={(showExcluded ? 'Include ' : 'Exclude ') + name}
                      onClick={() => (showExcluded && needsReview(f) ? setPending(f) : apply(f))}
                    >
                      {showExcluded ? <Plus /> : <Minus />}
                      {showExcluded ? 'Include' : 'Exclude'}
                    </button>
                  ) : (
                    <span className="locked">Excluded</span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <div className="dialog-foot">
          <div className="review-change" role="status" aria-atomic="true">
            {feedback && <span className="cut">{feedback}</span>}
          </div>
          {final && !showExcluded && included.length > 0 && (
            <label className="confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => {
                  setFeedback('')
                  setApproved(e.target.checked ? chosen : undefined)
                }}
              />
              I reviewed{' '}
              {included.length === 1
                ? 'this file and want the original.'
                : 'all ' + count(included.length) + ' and want the originals.'}
            </label>
          )}
          <div className="actions">
            <button className="btn" onClick={close}>
              Back
            </button>
            <button
              className="btn primary"
              disabled={!included.length || (final && !showExcluded && !confirmed)}
              onClick={proceed}
            >
              {showExcluded ? (
                'Review included files'
              ) : (
                <>
                  <Download />
                  {final ? 'Download original files (.zip)' : 'Review ZIP'}
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
      {pending && (
        <IncludeReview
          file={pending}
          close={() => setPending(undefined)}
          include={() => apply(pending)}
        />
      )}
    </>
  )
}
