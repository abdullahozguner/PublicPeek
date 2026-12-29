import { AtSign, ChevronDown, FileStack, FolderKey, GitCommitHorizontal, Info, Mail } from 'lucide-react'
import type { HistoryReport } from './historyReport'

const number = new Intl.NumberFormat('en-US')
const show = (value: number | null) => (value === null ? 'Unknown' : number.format(value))
const address = { githubNoreply: 'GitHub noreply', other: 'Other', unknown: 'Unknown' }
const headName = { detached: 'Detached', branch: 'Branch', unknown: 'Unknown', unborn: 'Unborn' }
const plural = (n: number | null, label: string) => show(n) + ' ' + label + (n === 1 ? '' : 's')

export function HistoryFindings({ report }: { report: HistoryReport }) {
  const { commitsExamined, current, historyIncludingHead: history, status } = report
  if (!current || !history)
    return (
      <p className="no-counts">
        No counts available. This report cannot tell you what earlier commits may contain.
      </p>
    )
  const rows = [
    {
      label: 'Other emails',
      icon: AtSign,
      total: history.distinctOtherAddresses,
      earlier: history.otherAddressesAbsentFromHead,
    },
    {
      label: 'Sensitive paths',
      icon: FolderKey,
      total: history.distinctSensitivePaths,
      earlier: history.sensitivePathsAbsentFromHead,
    },
    {
      label: 'GitHub noreply',
      icon: Mail,
      total: history.distinctGithubNoreplyAddresses,
      earlier: history.githubNoreplyAddressesAbsentFromHead,
    },
  ]
  const partial = status === 'incomplete'
  return (
    <>
      <div className="coverage-line">
        <span>
          <GitCommitHorizontal />
          {plural(commitsExamined, 'commit')} examined{' '}
          <strong className={partial ? 'partial' : 'complete'}>
            {partial ? 'Partial' : 'Complete'}
          </strong>
        </span>
        <span>
          <FileStack />
          {current.trackedFiles === null
            ? 'File count unknown'
            : plural(current.trackedFiles, 'tracked file') + ' at HEAD'}
        </span>
      </div>
      <table className="report-counts">
        <caption className="sr">
          {partial
            ? 'Partial findings in examined commits only'
            : 'Distinct findings in examined commits'}
        </caption>
        <thead>
          <tr>
            <th scope="col">{partial ? 'Partial counts' : 'Distinct values'}</th>
            <th scope="col">
              Current <span className="head-label">HEAD</span>
            </th>
            <th scope="col" className="earlier">
              Earlier only
            </th>
            <th scope="col">Total seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, icon: Icon, total, earlier }) => (
            <tr key={label}>
              <th scope="row">
                <span>
                  <Icon />
                  {label}
                </span>
              </th>
              <td>{show(earlier === null ? null : total - earlier)}</td>
              <td className="earlier">{earlier ? <strong>{show(earlier)}</strong> : show(earlier)}</td>
              <td>{show(total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="report-explanation">
        <Info />
        <p>
          <b>Earlier only</b> shows values missing from the latest commit (HEAD). One address used by
          both author and committer counts once.{' '}
          {partial &&
            (rows.some((row) => row.earlier === null)
              ? 'Unknown means a comparison with HEAD was unavailable.'
              : 'Only observed values are counted.')}
        </p>
      </div>
    </>
  )
}

export function Coverage({ report }: { report: HistoryReport }) {
  const { current, historyIncludingHead: history, head, shallow, limit, version } = report
  return (
    <details className="report-details">
      <summary>
        {current ? 'Commit roles and coverage' : 'Report coverage'} <ChevronDown />
      </summary>
      <div>
        {current && history && (
          <>
            <dl className="head-details">
              <div>
                <dt>Author at HEAD</dt>
                <dd>{address[current.author]}</dd>
              </div>
              <div>
                <dt>Committer at HEAD</dt>
                <dd>{address[current.committer]}</dd>
              </div>
              <div>
                <dt>Submodule links</dt>
                <dd>{show(current.submoduleLinks)}</dd>
              </div>
            </dl>
            <table className="report-counts roles">
              <caption>
                {report.status === 'incomplete' ? 'Partial role counts' : 'Role counts'} in examined
                commits, including HEAD
              </caption>
              <thead>
                <tr>
                  <th scope="col">Role</th>
                  <th scope="col">Noreply</th>
                  <th scope="col">Other</th>
                  <th scope="col">Unknown</th>
                </tr>
              </thead>
              <tbody>
                {(['author', 'committer'] as const).map((role) => (
                  <tr key={role}>
                    <th scope="row">{role === 'author' ? 'Author' : 'Committer'}</th>
                    <td>{show(history[role].githubNoreply)}</td>
                    <td>{show(history[role].other)}</td>
                    <td>{show(history[role].unknown)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Other emails fall outside GitHub’s noreply patterns and may belong to people, teams or
              bots. A GitHub noreply address can still identify an account. Sensitive paths are filename
              matches, which can miss private information.
            </p>
          </>
        )}
        <p>
          <b>Scope</b> · Local HEAD and reachable parents, including merges. Excludes other branches and
          tags as starting points, uncommitted changes, file contents, commit messages, submodule history
          and remotes.
        </p>
        <p className="scope-facts">
          <span>CLI v{version} · Schema 1</span>
          <span>{headName[head]} HEAD</span>
          <span>Shallow — {shallow === null ? 'Unknown' : shallow ? 'Yes' : 'No'}</span>
          <span>Limit — {plural(limit, 'commit')}</span>
        </p>
      </div>
    </details>
  )
}
