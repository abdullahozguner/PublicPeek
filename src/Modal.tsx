import { useId, useLayoutEffect, useRef } from 'react'
import { Check, X, TriangleAlert, FileArchive } from 'lucide-react'
import { fileLabel, type Snapshot } from './scan'
import { bytes } from './model'
import { Findings } from './Preview'

export function Modal({
  title,
  close,
  children,
  archive = false,
  toolbar,
  emblem,
  className,
}: {
  title: string
  close: () => void
  children: React.ReactNode
  archive?: boolean
  toolbar?: React.ReactNode
  emblem?: React.ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      // The primary review trigger becomes disabled when the last entry is removed.
      if (archive && opener instanceof HTMLButtonElement && opener.disabled) {
        document.querySelector<HTMLButtonElement>('.preview-action')?.focus()
      }
    }
  }, [archive])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={archive ? 'zip-dialog' : className}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={id}>
            {emblem}
            {archive && (
              <span className="zip-icon">
                <FileArchive />
              </span>
            )}
            {title}
          </h2>
          {toolbar}
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function IncludeReview({
  file,
  close,
  include,
}: {
  file: Snapshot
  close: () => void
  include: () => void
}) {
  return (
    <Modal title="Review file" close={close}>
      <div className="dialog-scroll">
        <p className="mono">
          {fileLabel(file)} · {bytes(file.size)}
        </p>
        <Findings file={file} />
      </div>
      <div className="dialog-foot inclusion">
        <p className="notice">
          <TriangleAlert />
          <span>
            AI text masks matches and skips unscanned files.{' '}
            <strong>ZIP keeps the original file name and contents.</strong>
          </span>
        </p>
        <div className="actions">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" onClick={include}>
            <Check />
            Include original
          </button>
        </div>
      </div>
    </Modal>
  )
}
