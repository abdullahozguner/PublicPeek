// Versioned JSON contract shared by the CLI writer and the browser reader.
export const limits = {
  commits: 10000,
  entries: 500000,
  metadataBytes: 128 * 1024 * 1024,
  objectBytes: 8 * 1024 * 1024,
  pathBytes: 4096,
  totalPathBytes: 64 * 1024 * 1024,
  depth: 128,
  seconds: 60,
}

// This is the complete vocabulary of diagnostics. Never forward an exception or Git output.
export const messages = {
  usage: 'Choose one local repository root. See --help for options.',
  gitUnavailable: 'Git could not start. Check your local Git installation and PATH.',
  gitUnsupported: 'This Git does not support the required offline options. Use a current Git version.',
  repository: 'Cannot open a local Git repository at this root. No parent directory was searched.',
  layout: 'Use a self-contained local repository without links, alternate stores or config includes.',
  head: 'HEAD is missing, unreadable or invalid. The current commit could not be verified.',
  changed: 'HEAD or the shallow boundary changed during the scan. Review a stable copy again.',
  shallow: 'This is a shallow repository. Earlier commits may be missing.',
  missingCommit: 'A commit is unavailable locally. Its ancestry may be missing.',
  missingTree: 'A tree is unavailable locally. Some tracked paths could not be checked.',
  missingBlob: 'A referenced file object is unavailable locally. Only its name could be checked.',
  identity: 'An original author or committer address could not be classified.',
  invalidObject: 'A Git object is malformed, corrupt or has an unexpected type.',
  gitRead:
    'Git reported an error or warning while reading local metadata. Check the repository locally.',
  commitLimit: 'The commit limit was reached with more history to check.',
  entryLimit: 'The path check reached the limit of 500,000 tree entries.',
  objectLimit: 'A single metadata object or control file exceeds 8 MiB.',
  metadataLimit: 'Commit and tree data exceed the 128 MiB budget.',
  pathLimit: 'A tracked path exceeds 4,096 bytes.',
  depthLimit: 'A tree exceeds 128 nested directories.',
  pathBudget: 'The total length of checked paths exceeds 64 MiB.',
  timeout: 'The 60-second time limit stopped the scan.',
  failed: 'The local check stopped unexpectedly. No conclusion is available.',
}
export type Code = keyof typeof messages

export type Address = 'githubNoreply' | 'other' | 'unknown'
export type Head = 'branch' | 'detached' | 'unborn' | 'unknown'
export type Current = {
  author: Address
  committer: Address
  trackedFiles: number | null
  submoduleLinks: number | null
  sensitivePaths: number | null
}
const scope = 'Local HEAD and all reachable parents, including merges.'
const excluded = [
  'staged, unstaged and untracked changes',
  'other branches and tags as starting points',
  'file contents, commit messages and submodule history',
  'remotes and actual GitHub visibility',
]
const caution = 'Other addresses may belong to teams or bots. Noreply can identify accounts.'
const caveat = 'Filename rules can miss sensitive paths. This check cannot establish safety.'
const tally = () => ({ githubNoreply: 0, other: 0, unknown: 0 })

export function totals() {
  return {
    author: tally(),
    committer: tally(),
    distinctGithubNoreplyAddresses: 0,
    githubNoreplyAddressesAbsentFromHead: null as number | null,
    distinctOtherAddresses: 0,
    otherAddressesAbsentFromHead: null as number | null,
    distinctSensitivePaths: 0,
    sensitivePathsAbsentFromHead: null as number | null,
  }
}

export function reportShape(version: string, maxCommits = limits.commits) {
  return {
    schemaVersion: 1,
    version,
    status: 'error' as 'error' | 'empty' | 'complete' | 'incomplete',
    scope,
    head: 'unknown' as Head,
    shallow: null as boolean | null,
    commitsExamined: 0,
    current: null as Current | null,
    historyIncludingHead: null as ReturnType<typeof totals> | null,
    issues: [] as { code: Code; message: string }[],
    limits: { ...limits, commits: maxCommits },
    excluded,
    cautions: [caution, caveat],
  }
}
export type Report = ReturnType<typeof reportShape>
