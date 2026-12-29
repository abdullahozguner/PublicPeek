import { remaining, repository } from './git.ts'
import { withObjects, type Objects } from './objects.ts'
import { parseCommit, treeEntries, sensitivePath } from './parse.ts'
import { issue, limits, newReport, Stop, totals, type Report } from './report.ts'

// Walk the tip first. A tree seen again under a different prefix may reveal
// different sensitive paths. A shared tree under the same prefix needs one check.
function fileReview(objects: Objects, report: Report, deadline: number) {
  const visited = new Set<string>()
  const checkedBlobs = new Set<string>()
  const paths = new Set<string>()
  let entries = 0
  let pathBytes = 0
  async function review(root: string) {
    const pending = [{ id: root, prefix: '', depth: 0 }]
    let files = 0
    let links = 0
    let complete = true
    while (pending.length) {
      const { id, prefix, depth } = pending.pop()!
      if (visited.has(id + prefix)) continue
      if (depth > limits.depth) throw new Stop('depthLimit')
      visited.add(id + prefix)
      const tree = await objects.read(id, 'tree')
      if (tree === null) {
        issue(report, 'missingTree')
        complete = false
        continue
      }
      const blobs: string[] = []
      for (const entry of treeEntries(tree, id.length, prefix)) {
        if (++entries > limits.entries) throw new Stop('entryLimit')
        if (entries % 512 === 0) remaining(deadline)
        pathBytes += entry.path.length
        if (pathBytes > limits.totalPathBytes) throw new Stop('pathBudget')
        if (entry.directory) {
          pending.push({ id: entry.id, prefix: entry.path + '/', depth: depth + 1 })
          continue
        }
        if (entry.link) links++
        else {
          files++
          if (!checkedBlobs.has(entry.id)) {
            checkedBlobs.add(entry.id)
            blobs.push(entry.id)
          }
        }
        if (sensitivePath(entry.path)) paths.add(entry.path)
      }
      if (!(await objects.blobsPresent(blobs))) issue(report, 'missingBlob')
    }
    return complete ? { trackedFiles: files, submoduleLinks: links, sensitivePaths: paths.size } : null
  }
  return { review, paths }
}

async function walk(
  repo: ReturnType<typeof repository>,
  objects: Objects,
  report: Report,
  deadline: number,
) {
  const history = totals()
  const files = fileReview(objects, report, deadline)
  const addresses = { githubNoreply: new Set<string>(), other: new Set<string>() }
  let tipAddresses: { githubNoreply: number; other: number } | null = null
  const queue = new Set([repo.id])
  let attempted = 0
  try {
    // Set iteration visits appended parents in breadth-first order and deduplicates merges.
    for (const id of queue) {
      if (++attempted > report.limits.commits) throw new Stop('commitLimit')
      const bytes = await objects.read(id, 'commit')
      if (bytes === null) {
        issue(report, 'missingCommit')
        continue
      }
      const commit = parseCommit(bytes, id.length)
      report.commitsExamined++
      report.historyIncludingHead = history
      for (const role of ['author', 'committer'] as const) {
        const address = commit[role]
        history[role][address.kind]++
        if (address.kind === 'unknown') issue(report, 'identity')
        else addresses[address.kind].add(address.value)
      }
      if (id === repo.id) {
        if (commit.author.kind !== 'unknown' && commit.committer.kind !== 'unknown')
          tipAddresses = { githubNoreply: addresses.githubNoreply.size, other: addresses.other.size }
        report.current = {
          author: commit.author.kind,
          committer: commit.committer.kind,
          trackedFiles: null,
          submoduleLinks: null,
          sensitivePaths: null,
        }
      }
      const snapshot = await files.review(commit.tree)
      if (id === repo.id && report.current && snapshot) Object.assign(report.current, snapshot)
      if (!repo.boundary.has(id)) {
        for (const parent of commit.parents) {
          if (queue.size > report.limits.commits) break
          queue.add(parent)
        }
      }
    }
  } finally {
    history.distinctOtherAddresses = addresses.other.size
    history.distinctGithubNoreplyAddresses = addresses.githubNoreply.size
    history.distinctSensitivePaths = files.paths.size
    if (tipAddresses !== null) {
      history.otherAddressesAbsentFromHead = addresses.other.size - tipAddresses.other
      history.githubNoreplyAddressesAbsentFromHead =
        addresses.githubNoreply.size - tipAddresses.githubNoreply
    }
    if (report.current?.sensitivePaths != null)
      history.sensitivePathsAbsentFromHead = files.paths.size - report.current.sensitivePaths
  }
}

export async function checkHistory(root: string, maxCommits = limits.commits) {
  const report = newReport(maxCommits)
  const deadline = performance.now() + limits.seconds * 1000
  try {
    if (!Number.isInteger(maxCommits) || maxCommits < 1 || maxCommits > limits.commits)
      throw new Stop('usage')
    const repo = repository(root, deadline)
    report.head = repo.head
    report.shallow = repo.shallow
    if (report.shallow) issue(report, 'shallow')
    if (repo.unavailable) issue(report, 'missingCommit')
    if (repo.id)
      await withObjects(repo.objects(), deadline, (objects) => walk(repo, objects, report, deadline))
    repo.verify()
    report.status = report.issues.length ? 'incomplete' : repo.id ? 'complete' : 'empty'
  } catch (error) {
    const code = error instanceof Stop ? error.code : 'failed'
    issue(report, code)
    report.status = report.head === 'unknown' ? 'error' : 'incomplete'
  }
  return report
}
