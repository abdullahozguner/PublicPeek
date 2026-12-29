import pkg from '../package.json' with { type: 'json' }

import { limits, messages, reportShape, type Code, type Report } from './schema.ts'
export { limits, totals, type Code, type Report } from './schema.ts'

export class Stop extends Error {
  code: Code
  constructor(code: Code) {
    super(messages[code])
    this.code = code
  }
}

export function newReport(maxCommits = limits.commits) {
  return reportShape(pkg.version, maxCommits)
}

export function issue(report: Report, code: Code) {
  if (!report.issues.some((item) => item.code === code))
    report.issues.push({ code, message: messages[code] })
}

const labels = { githubNoreply: 'GitHub noreply', other: 'Other', unknown: 'Unknown' }
const value = (count: number | null) => count ?? 'unknown'

export function render(report: Report) {
  const { version, status, current, commitsExamined, historyIncludingHead: history, issues } = report
  const partial = status === 'incomplete'
  const review =
    history &&
    (history.distinctOtherAddresses ||
      history.distinctSensitivePaths ||
      history.githubNoreplyAddressesAbsentFromHead)
  const title = {
    error: 'Unable to check history',
    empty: 'No commits at HEAD yet',
    incomplete: 'Incomplete check · Counts may be partial',
    complete: review
      ? 'Review before sharing'
      : 'Only GitHub noreply addresses seen. No sensitive paths matched.',
  }[status]
  const lines = [
    'PublicPeek  /  Git history  v' + version,
    title,
    '',
    report.scope,
    'HEAD  ' +
      report.head +
      '   ·   Commits examined  ' +
      commitsExamined +
      '   ·   Limit  ' +
      report.limits.commits,
  ]
  if (issues.length) lines.push('', ...issues.map(({ message }) => '! ' + message))
  if (current && history) {
    const row = (name: string, counts: NonNullable<Report['historyIncludingHead']>['author']) =>
      name.padEnd(14) +
      String(counts.githubNoreply).padStart(14) +
      String(counts.other).padStart(10) +
      String(counts.unknown).padStart(10)
    lines.push(
      '',
      'Current HEAD',
      '  Tracked files      ' + value(current.trackedFiles),
      '  Submodule links    ' + value(current.submoduleLinks),
      '  Sensitive paths    ' + value(current.sensitivePaths),
      '  Author             ' + labels[current.author],
      '  Committer          ' + labels[current.committer],
      '',
      'History including HEAD' + (partial ? ' · partial' : ''),
      '  Email role    GitHub noreply     Other   Unknown',
      '  ' + row('Author', history.author),
      '  ' + row('Committer', history.committer),
      '',
      '  Distinct findings         Total    Absent from HEAD',
      '  Other addresses      ' +
        String(history.distinctOtherAddresses).padStart(10) +
        String(value(history.otherAddressesAbsentFromHead)).padStart(20),
      '  GitHub noreply       ' +
        String(history.distinctGithubNoreplyAddresses).padStart(10) +
        String(value(history.githubNoreplyAddressesAbsentFromHead)).padStart(20),
      '  Sensitive paths      ' +
        String(history.distinctSensitivePaths).padStart(10) +
        String(value(history.sensitivePathsAbsentFromHead)).padStart(20),
    )
    if (review) lines.push('')
    if (
      history.otherAddressesAbsentFromHead ||
      history.githubNoreplyAddressesAbsentFromHead ||
      history.sensitivePathsAbsentFromHead
    )
      lines.push('Earlier commits can still reveal details missing from HEAD.')
    if (review) lines.push('Review the original history privately before sharing it.')
  }
  lines.push(
    '',
    'Outside this check',
    ...report.excluded.map((text) => '  - ' + text),
    '',
    ...report.cautions,
  )
  return lines.join('\n')
}
