// Only the CLI's data contract is shared. No Git or Node APIs enter the client.
import { limits, messages, reportShape, totals, type Code, type Report } from '../history/schema.ts'

export const maxReportBytes = 64 * 1024
// New versions are admitted only after testing their actual CLI output.
const versions = ['0.2.1', '0.2.2', '0.3.0-rc.1', '0.3.0', '0.4.0']
export const supportedVersions =
  versions
    .slice(0, -1)
    .map((v) => 'v' + v)
    .join(', ') +
  ' or v' +
  versions.at(-1)
const template = reportShape(versions[0])
const roles = ['author', 'committer'] as const
const kinds = ['githubNoreply', 'other', 'unknown'] as const

// The view never receives the original File, serialized JSON or diagnostic text.
export type HistoryReport = Pick<
  Report,
  'version' | 'status' | 'head' | 'shallow' | 'commitsExamined' | 'current' | 'historyIncludingHead'
> & { codes: Code[]; limit: number }

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid history report')
}

function shape(value: unknown, keys: object) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  check(Object.keys(value).length === Object.keys(keys).length)
  for (const key of Object.keys(keys)) check(Object.hasOwn(value, key))
}

function count(value: number, max: number) {
  check(Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0) && value <= max)
}

// JSON.parse checks grammar but silently collapses repeated keys and rounds numbers.
// The CLI writes only unsigned decimal integers. Check their spelling and decoded
// field names before trusting the parsed values, including escaped duplicates.
function parse(source: string): Report {
  const value = JSON.parse(source)
  const stack: Set<string>[] = []
  const tokens = /"(?:[^"\\]|\\[\s\S])*"\s*:?|[[\]{}]|-?\d[\d.eE+-]*/g
  for (const [token] of source.matchAll(tokens)) {
    if (token === '{' || token === '[') {
      check(stack.length < 4)
      stack.push(new Set())
    } else if (token === '}' || token === ']') stack.pop()
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1))
      const seen = stack.at(-1)!
      check(!seen.has(key))
      seen.add(key)
    } else if (token[0] !== '"') check(/^\d+$/.test(token))
  }
  shape(value, template)
  return value
}

function checkCounts(report: Report, codes: Code[]) {
  const { commitsExamined: commits, current, historyIncludingHead: history } = report
  if (!commits) {
    check(current === null && history === null)
    check(
      !codes.some((c) =>
        [
          'identity',
          'missingTree',
          'missingBlob',
          'commitLimit',
          'entryLimit',
          'depthLimit',
          'pathLimit',
          'pathBudget',
        ].includes(c),
      ),
    )
    return
  }
  check(current && history)
  shape(current, { author: 0, committer: 0, trackedFiles: 0, submoduleLinks: 0, sensitivePaths: 0 })
  shape(history, totals())
  for (const role of roles) {
    const tally = history[role]
    shape(tally, totals()[role])
    for (const kind of kinds) count(tally[kind], commits)
    check(tally.other + tally.githubNoreply + tally.unknown === commits)
    check(kinds.includes(current[role]) && tally[current[role]] > 0)
  }
  const { author, committer } = history
  const unclassified = author.unknown + committer.unknown > 0
  check(codes.includes('identity') === unclassified)
  for (const kind of ['githubNoreply', 'other'] as const) {
    const noreply = kind === 'githubNoreply'
    const distinct = noreply ? history.distinctGithubNoreplyAddresses : history.distinctOtherAddresses
    const earlier = noreply
      ? history.githubNoreplyAddressesAbsentFromHead
      : history.otherAddressesAbsentFromHead
    const occurrences = author[kind] + committer[kind]
    const atHead = roles.filter((role) => current[role] === kind).length
    count(distinct, occurrences)
    check((occurrences === 0) === (distinct === 0))
    if (current.author === 'unknown' || current.committer === 'unknown') check(earlier === null)
    else {
      check(earlier !== null)
      count(earlier, Math.min(distinct, occurrences - atHead))
      const atTip = distinct - earlier
      check(atTip >= Math.min(1, atHead) && atTip <= atHead)
    }
  }
  const { trackedFiles, submoduleLinks, sensitivePaths } = current
  const { distinctSensitivePaths, sensitivePathsAbsentFromHead: earlier } = history
  count(distinctSensitivePaths, limits.entries)
  if (trackedFiles === null) {
    check(submoduleLinks === null && sensitivePaths === null && earlier === null)
    // A missing tree can leave an unknown tip while the walk continues.
    // Any other interruption during the tip tree stops before a parent.
    if (commits > 1) check(codes.includes('missingTree'))
    check(
      codes.some(
        (c) =>
          !['shallow', 'identity', 'missingBlob', 'missingCommit', 'commitLimit', 'changed'].includes(c),
      ),
    )
  } else {
    if (commits === 1) check(!codes.includes('missingTree'))
    check(submoduleLinks !== null && sensitivePaths !== null && earlier !== null)
    count(trackedFiles, limits.entries)
    count(submoduleLinks, limits.entries - trackedFiles)
    count(sensitivePaths, trackedFiles + submoduleLinks)
    count(earlier, commits === 1 ? 0 : limits.entries - trackedFiles - submoduleLinks)
    check(earlier + sensitivePaths === distinctSensitivePaths)
  }
}

export function decodeReport(bytes: Uint8Array): HistoryReport {
  check(bytes.byteLength > 0 && bytes.byteLength <= maxReportBytes)
  let report: Report
  try {
    report = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    // JSON syntax errors may include the offending input.
    throw new Error('Invalid history report')
  }
  const { version, status, head, shallow, issues, current, historyIncludingHead, commitsExamined } =
    report
  check(report.schemaVersion === 1 && versions.includes(version))
  check(report.scope === template.scope)
  for (const field of ['excluded', 'cautions'] as const) {
    const list = report[field]
    check(Array.isArray(list) && list.length === template[field].length)
    check(list.every((s, i) => s === template[field][i]))
  }
  shape(report.limits, limits)
  const limit = report.limits.commits
  count(limit, limits.commits)
  check(limit > 0)
  for (const key of Object.keys(limits) as (keyof typeof limits)[])
    if (key !== 'commits') check(report.limits[key] === limits[key])

  check(Array.isArray(issues) && issues.length <= Object.keys(messages).length)
  const codes: Code[] = []
  for (const issue of issues) {
    shape(issue, { code: 0, message: 0 })
    const code = issue.code
    check(typeof code === 'string' && Object.hasOwn(messages, code) && !codes.includes(code))
    check(issue.message === messages[code])
    codes.push(code)
  }
  count(commitsExamined, limit)
  check(['branch', 'detached', 'unborn', 'unknown'].includes(head))
  if (status === 'error') {
    check(head === 'unknown' && shallow === null && !commitsExamined && codes.length === 1)
    check(
      [
        'usage',
        'gitUnavailable',
        'gitUnsupported',
        'repository',
        'layout',
        'head',
        'gitRead',
        'timeout',
        'objectLimit',
        'failed',
      ].includes(codes[0]),
    )
  } else {
    check(head !== 'unknown' && typeof shallow === 'boolean' && shallow === codes.includes('shallow'))
    if (head === 'unborn') {
      check(!commitsExamined)
      check(codes.every((c) => !['missingCommit', 'metadataLimit', 'invalidObject'].includes(c)))
    }
    if (status === 'empty') check(head === 'unborn' && !codes.length)
    else if (status === 'complete') check(commitsExamined && !codes.length)
    else {
      check(
        status === 'incomplete' &&
          codes.length &&
          !codes.includes('usage') &&
          !codes.includes('gitUnsupported'),
      )
      // Only these diagnostics allow the walk to continue. A stopping
      // diagnostic, if present, must be the last one in the CLI's list.
      const warnings: Code[] = ['shallow', 'missingCommit', 'missingTree', 'missingBlob', 'identity']
      check(codes.slice(0, -1).every((code) => warnings.includes(code)))
      if (shallow) check(codes[0] === 'shallow')
      if (codes.includes('missingCommit')) check(commitsExamined < limit)
      if (head !== 'unborn' && !commitsExamined) check(codes.some((c) => c !== 'shallow'))
      if (codes.includes('commitLimit')) {
        // Missing commits also consume attempts but are never counted as examined.
        check(commitsExamined === limit || codes.includes('missingCommit'))
      }
    }
  }
  checkCounts(report, codes)
  return { version, status, head, shallow, commitsExamined, current, historyIncludingHead, limit, codes }
}
