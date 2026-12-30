import { EyeOff, FolderOpen, RotateCcw, ShieldCheck } from 'lucide-react'
import { fileLabel, statuses, type Snapshot } from './scan'
import { assemble, bytes, count, needsReview, sizeOf, summary } from './model'
import { FileIcon } from './Icons'
import { PagedText } from './PagedText'
import { IncludeReview, Modal } from './Modal'
import { ZipReview, type ReviewProps } from './ZipReview'

export type Action = 'include' | 'manifest' | 'text' | 'github' | 'download'
export function ReviewDialog({
  action,
  file,
  sample,
  include,
  ...props
}: ReviewProps & { action: Action; file: Snapshot; sample: boolean; include: () => void }) {
  const { files, chosen, close } = props
  if (action === 'include') return <IncludeReview file={file} close={close} include={include} />
  if (action === 'manifest' || action === 'download')
    return <ZipReview {...props} final={action === 'download'} />
  const { ai, github, selected } = summary(files, chosen)
  if (action === 'text')
    return (
      <Modal title="AI text preview" close={close}>
        <div className="dialog-scroll">
          <p className="caption">
            <EyeOff />
            {count(ai.length)} · Masked UTF-8 text only · Never sent
          </p>
          <p>
            {selected.length > ai.length
              ? count(selected.length - ai.length, 'selected file') + ' skipped. '
              : ''}
            This is the assembled text. Automated checks may miss private information.
          </p>
          <PagedText text={ai.length ? assemble(ai) : 'No text files selected.'} />
        </div>
      </Modal>
    )

  return (
    <Modal title="GitHub comparison" close={close}>
      <div className="dialog-scroll">
        <p className="notice">Git history not scanned</p>
        {sample ? (
          <>
            <p>
              Simulation only. This fictional repository includes notes.md and a binary file, even if
              excluded here. The sample .env.local was never tracked. Changing your selection affects ZIP
              and AI text only.
            </p>
            <h3 className="list-heading">
              {count(github.length)} · {bytes(sizeOf(github))} in simulation
            </h3>
            {github.map((f) => (
              <div className="manifest" key={f.path}>
                <FileIcon path={f.path} />
                <span>
                  {fileLabel(f)}
                  {needsReview(f) && (
                    <small>
                      {f.status === 'text' ? count(f.findings.length, 'finding') : statuses[f.status]}
                    </small>
                  )}
                </span>
                <span>{bytes(f.size)}</span>
              </div>
            ))}
          </>
        ) : (
          <p>
            Browsers only provide a folder snapshot. PublicPeek cannot tell which files are tracked,
            ignored or present in earlier commits. No connection to GitHub is made.
          </p>
        )}
      </div>
    </Modal>
  )
}

export function SourceLink({ icon = false }: { icon?: boolean }) {
  return (
    <a
      href="https://github.com/abdullahozguner/PublicPeek"
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      className={icon ? 'source icon' : 'source'}
      aria-label="View source on GitHub (opens in a new tab)"
      title="View source on GitHub"
    >
      {icon ? (
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
          <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.39v-1.49c-2.23.49-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.49.05-.48.05-.48.8.06 1.23.83 1.23.83.71 1.23 1.87.88 2.33.67.07-.52.28-.88.51-1.08-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.74-3.66 3.94.29.25.55.74.55 1.49v2.31c0 .22.15.46.55.39A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
        </svg>
      ) : (
        'View source on GitHub'
      )}
    </a>
  )
}

export function About({ close }: { close: () => void }) {
  return (
    <Modal title="Local processing" close={close}>
      <div className="dialog-scroll about">
        <h3>
          <ShieldCheck />
          In your browser
        </h3>
        <p>
          No uploads, telemetry or account. Files are treated as data. PublicPeek does not execute them
          or store your project in browser storage.
          {import.meta.env.MODE !== 'offline' && (
            <>
              {' '}
              <SourceLink />
            </>
          )}
        </p>
        <h3>
          <FolderOpen />
          What gets checked
        </h3>
        {import.meta.env.MODE === 'offline' && (
          <p>
            The offline preview uses only the built-in sample for file review. Folder import and dropping
            files are unavailable. Use the example JSON files to try report import.
          </p>
        )}
        <p>
          Up to 1,500 files and 32 MiB of non-Git data. Text checks cover UTF-8 files up to 512 KiB,
          20,000 lines and 100 findings. Binary, large and complex files stay out by default. Git
          metadata is always blocked.
        </p>
        <p>
          Findings are hints. Secrets, private notes and sensitive names can be missed. ZIP preserves
          original bytes and paths. AI text is a masked local preview. Git history is outside this
          review. The separate report viewer accepts one redacted CLI report in memory. It cannot verify
          its source, freshness or relationship to a folder.
        </p>
        <h3>
          <RotateCcw />
          Clearing a session
        </h3>
        <p>
          Close Paste &amp; Mask to discard its text. Only Copy preview writes to the clipboard. Your
          device may keep a copy. Reset or reload to discard the project, report and selections from
          memory. Previously downloaded files remain on your device.
        </p>
      </div>
    </Modal>
  )
}
