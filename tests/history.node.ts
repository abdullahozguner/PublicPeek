import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, renameSync, appendFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { gitEnvironment, repository } from '../history/git.ts'
import { parseCommit, treeEntries, sensitivePath } from '../history/parse.ts'
import { limits, render, Stop, type Report } from '../history/report.ts'
import { checkHistory } from '../history/scan.ts'
import { decodeReport } from '../src/historyReport.ts'
import { fixture, fictional, marker, noreply } from '../scripts/history-fixtures.ts'

const cli = resolve(import.meta.dirname, '../history/cli.ts')
const demo = resolve(import.meta.dirname, '../scripts/history-demo.ts')
const repo = (t: TestContext, init?: string[]) => {
  const f = fixture(init)
  t.after(f.cleanup)
  return f
}
type Fixture = ReturnType<typeof fixture>

function snapshot(dir: string) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .sort()
    .map((path) => {
      const name = join(dir, path)
      const stat = lstatSync(name, { bigint: true })
      const hash = stat.isFile() ? createHash('sha256').update(readFileSync(name)).digest('hex') : ''
      return [path, stat.mode, stat.size, stat.mtimeNs, hash]
    })
}
function redacted(output: string, extra: string[] = []) {
  for (const raw of [
    '@',
    'Orbit',
    'Fictional',
    marker,
    '東京',
    '.env',
    '.pem',
    'credentials.',
    'publicpeek-synthetic-',
    ...extra,
  ])
    assert.ok(!output.includes(raw), 'A private fixture field escaped')
  assert.doesNotMatch(output, /[a-f0-9]{40}|[A-Za-z]:[\\/]|\/(?:Users|home|tmp)\/|\u001b/)
}
function command(args: string[], status = 0, env = process.env, tool = cli) {
  const result = spawnSync(process.execPath, [tool, ...args], { env, encoding: 'utf8', timeout: 30000 })
  redacted(result.stderr + result.stdout)
  assert.equal(result.stderr, '')
  assert.equal(result.status, status, result.stdout)
  return result.stdout
}
function json(args: string[], status = 0, env = process.env): Report {
  const bytes = command(['--json', ...args], status, env)
  const report = JSON.parse(bytes)
  assert.equal(decodeReport(Buffer.from(bytes)).status, report.status)
  assert.equal(report.schemaVersion, 1)
  assert.equal(report.version, '0.3.0')
  return report
}
function code(report: Report, expected: string) {
  assert.ok(decodeReport(Buffer.from(JSON.stringify(report))).codes.some((c) => c === expected))
  assert.ok(
    report.issues.some((issue) => issue.code === expected),
    JSON.stringify(report.issues),
  )
  assert.ok(report.status === 'incomplete' || report.status === 'error')
  assert.doesNotMatch(render(report), /No sensitive paths matched|no issues|clean scan/i)
  redacted(JSON.stringify(report) + render(report))
}
function hide(f: Fixture, id: string) {
  const source = join(f.dir, '.git', 'objects', id.slice(0, 2), id.slice(2))
  renameSync(source, join(f.root, 'withheld-object'))
}
function pair(f: Fixture) {
  f.put('README.md')
  f.put('.env.orbit')
  const first = f.commit(fictional)
  f.git('rm', '-q', '--', '.env.orbit')
  const tip = f.commit()
  return { first, tip }
}

test('acceptance demo shows the same final snapshot with two different histories', () => {
  const { before, after, control } = JSON.parse(command(['--json'], 0, process.env, demo))
  assert.equal(before.current.sensitivePaths, 1)
  assert.equal(before.current.trackedFiles, 11)
  assert.equal(after.current.trackedFiles, 10)
  assert.equal(before.current.author, 'other')
  assert.equal(before.current.committer, 'other')
  assert.deepEqual(after.current, control.current)
  assert.equal(after.commitsExamined, 2)
  assert.equal(control.commitsExamined, 2)
  assert.equal(after.historyIncludingHead.sensitivePathsAbsentFromHead, 1)
  assert.equal(after.historyIncludingHead.otherAddressesAbsentFromHead, 1)
  assert.equal(control.historyIncludingHead.distinctSensitivePaths, 0)
  assert.equal(control.historyIncludingHead.distinctOtherAddresses, 0)
  assert.equal(control.historyIncludingHead.author.githubNoreply, 2)
})

test('redacted human and JSON output keep deletion, both roles and HEAD separate', (t) => {
  const f = repo(t)
  pair(f)
  const report = json([f.dir])
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 2)
  assert.equal(report.head, 'branch')
  assert.equal(report.shallow, false)
  assert.deepEqual(report.current, {
    trackedFiles: 1,
    submoduleLinks: 0,
    sensitivePaths: 0,
    author: 'githubNoreply',
    committer: 'githubNoreply',
  })
  assert.deepEqual(report.historyIncludingHead, {
    author: { githubNoreply: 1, other: 1, unknown: 0 },
    committer: { githubNoreply: 1, other: 1, unknown: 0 },
    distinctGithubNoreplyAddresses: 1,
    githubNoreplyAddressesAbsentFromHead: 0,
    distinctOtherAddresses: 1,
    otherAddressesAbsentFromHead: 1,
    distinctSensitivePaths: 1,
    sensitivePathsAbsentFromHead: 1,
  })
  const human = command([f.dir])
  assert.equal(human.trim(), render(report))
  assert.match(human, /Earlier commits can still reveal/)
  assert.match(human, /Other addresses\s+1\s+1/)
  assert.match(human, /Sensitive paths\s+1\s+1/)
  assert.doesNotMatch(human, /personal|guarantee/i)
})

test('original identities survive mailmap, distinct roles, repeats and lookalike domains', async (t) => {
  const f = repo(t)
  f.put('.mailmap', 'Mapped <' + noreply + '> <' + fictional + '>\n')
  f.commit(fictional, noreply)
  f.commit('orbit@users.noreply.github.com.invalid', fictional)
  f.commit('demo@USERS.NOREPLY.GITHUB.COM', fictional)
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.current?.author, 'githubNoreply')
  assert.equal(report.current?.committer, 'other')
  assert.deepEqual(report.historyIncludingHead?.author, { githubNoreply: 1, other: 2, unknown: 0 })
  assert.deepEqual(report.historyIncludingHead?.committer, { githubNoreply: 1, other: 2, unknown: 0 })
  assert.equal(report.historyIncludingHead?.distinctOtherAddresses, 2)
  assert.equal(report.historyIncludingHead?.otherAddressesAbsentFromHead, 1)
  assert.equal(report.historyIncludingHead?.distinctGithubNoreplyAddresses, 2)
  assert.equal(report.historyIncludingHead?.githubNoreplyAddressesAbsentFromHead, 1)
  redacted(JSON.stringify(report))
})

test('merge follows both parents once, including a path deleted on the second side', async (t) => {
  const f = repo(t)
  f.put('base')
  f.commit()
  f.git('switch', '-qc', 'second')
  f.put('credentials.東京')
  f.commit(fictional, noreply)
  f.git('rm', '-q', 'credentials.東京')
  f.commit()
  f.git('switch', '-q', 'main')
  f.put('first')
  f.commit()
  f.git('merge', '--no-ff', '-qm', marker, 'second')
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 5)
  assert.equal(report.historyIncludingHead?.author.other, 1)
  assert.equal(report.historyIncludingHead?.committer.other, 0)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
  assert.equal(report.current?.trackedFiles, 2)
})

test('tip snapshot ignores staged edits and removals, untracked files, tags and unrelated branches', async (t) => {
  const f = repo(t)
  f.put('base')
  f.commit()
  f.git('switch', '-qc', 'hidden-Orbit')
  f.put('hidden.pem')
  f.commit(fictional)
  f.git('tag', 'hidden-tag')
  f.git('switch', '-q', 'main')
  f.put('base', 'edited')
  f.put('.env.staged')
  f.git('add', '--force', '.env.staged')
  f.git('rm', '--cached', '--quiet', 'base')
  f.put('additional')
  f.put('secret.key')
  const before = snapshot(f.dir)
  const report = await checkHistory(f.dir)
  assert.deepEqual(snapshot(f.dir), before)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 1)
  assert.equal(report.current?.trackedFiles, 1)
  assert.equal(report.historyIncludingHead?.distinctSensitivePaths, 0)
  assert.equal(report.historyIncludingHead?.distinctOtherAddresses, 0)
})

test('renames, Unicode and the same subtree at different prefixes use exact path keys', async (t) => {
  const f = repo(t)
  f.put('safe/çalışma.txt')
  f.put('.ssh/çalışma.txt')
  f.put('東京/secret.old')
  f.commit()
  f.git('mv', '東京/secret.old', '東京/new.txt')
  f.put('東京/証明.PEM')
  f.commit()
  f.commit()
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.current?.trackedFiles, 4)
  assert.equal(report.current?.sensitivePaths, 2)
  assert.equal(report.historyIncludingHead?.distinctSensitivePaths, 3)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
  redacted(JSON.stringify(report), ['çalışma', '.ssh', '証明', 'secret.old'])
})

test('empty and unborn with staged files are distinct from a committed empty tree', (t) => {
  const f = repo(t)
  f.put('.env.staged')
  f.git('add', '-f', '.env.staged')
  const report = json([f.dir])
  assert.equal(report.status, 'empty')
  assert.equal(report.head, 'unborn')
  assert.equal(report.commitsExamined, 0)
  assert.equal(report.current, null)
  assert.equal(report.historyIncludingHead, null)
  const empty = repo(t)
  empty.commit()
  const checked = json([empty.dir])
  assert.equal(checked.commitsExamined, 1)
  assert.equal(checked.status, 'complete')
  assert.equal(checked.current?.trackedFiles, 0)
})

test('a tag named HEAD never supplies a missing branch tip', async (t) => {
  const f = repo(t)
  const { first } = pair(f)
  f.git('update-ref', 'refs/tags/HEAD', first)
  assert.equal((await checkHistory(f.dir)).commitsExamined, 2)
  f.git('symbolic-ref', 'HEAD', 'refs/heads/unborn')
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'empty')
  assert.equal(report.commitsExamined, 0)
})

test('detached tip uses that commit and no newer branch or tag', async (t) => {
  const f = repo(t)
  const { first } = pair(f)
  f.git('switch', '-q', '--detach', first)
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.head, 'detached')
  assert.equal(report.commitsExamined, 1)
  assert.equal(report.current?.sensitivePaths, 1)
})

test('raw parent links and original tree win over local replacement objects', async (t) => {
  const f = repo(t)
  const { first, tip } = pair(f)
  f.git('replace', tip, first)
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 2)
  assert.equal(report.current?.sensitivePaths, 0)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
})

test('shallow boundary is honored even with the excluded parent available locally', (t) => {
  const f = repo(t)
  const { tip } = pair(f)
  f.put('.git/shallow', tip + '\n')
  assert.equal(f.git('rev-parse', '--is-shallow-repository'), 'true')
  const before = snapshot(f.dir)
  const report = json([f.dir], 2)
  code(report, 'shallow')
  assert.equal(report.shallow, true)
  assert.equal(report.commitsExamined, 1)
  assert.equal(report.historyIncludingHead?.distinctSensitivePaths, 0)
  assert.deepEqual(snapshot(f.dir), before)
})

test('an empty shallow marker still suppresses a complete result', async (t) => {
  const f = repo(t)
  pair(f)
  f.put('.git/shallow', '')
  assert.equal(f.git('rev-parse', '--is-shallow-repository'), 'true')
  const report = await checkHistory(f.dir)
  code(report, 'shallow')
  assert.equal(report.shallow, true)
})

test('local grafts and even an unreadable index do not alter original ancestry', async (t) => {
  const f = repo(t)
  const { tip } = pair(f)
  f.put('.git/index', 'Synthetic invalid index')
  f.put('.git/info/grafts', tip + '\n')
  const before = snapshot(f.dir)
  const report = await checkHistory(f.dir)
  assert.deepEqual(snapshot(f.dir), before)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 2)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
})

test('lowered limit reports partial counts only when there is more history', (t) => {
  const f = repo(t)
  pair(f)
  const report = json(['--max-commits', '1', f.dir], 2)
  code(report, 'commitLimit')
  assert.equal(report.commitsExamined, 1)
  assert.equal(report.current?.trackedFiles, 1)
  assert.equal(json([f.dir, '--max-commits', '2']).status, 'complete')
  assert.match(command(['--max-commits', '1', f.dir], 2), /Incomplete check/)
})

test('missing commit in a synthetic promisor repository is never fetched', (t) => {
  const f = repo(t)
  const { first } = pair(f)
  hide(f, first)
  appendFileSync(
    join(f.dir, '.git', 'config'),
    '\n[remote "fixture"]\n\tpromisor = true\n\turl = file:///unavailable-synthetic-store\n',
  )
  const before = snapshot(f.dir)
  const report = json([f.dir], 2)
  code(report, 'missingCommit')
  assert.equal(report.commitsExamined, 1)
  assert.deepEqual(snapshot(f.dir), before)
})

test('missing tip object cannot be called an empty repository', (t) => {
  const f = repo(t)
  const { tip } = pair(f)
  hide(f, tip)
  const report = json([f.dir], 2)
  code(report, 'missingCommit')
  assert.equal(report.current, null)
  assert.equal(report.commitsExamined, 0)
})

test('missing tip tree leaves path comparison unknown without discarding older addresses', async (t) => {
  const f = repo(t)
  pair(f)
  hide(f, f.git('rev-parse', 'HEAD^{tree}'))
  const report = await checkHistory(f.dir)
  code(report, 'missingTree')
  assert.equal(report.current?.trackedFiles, null)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, null)
  assert.equal(report.historyIncludingHead?.otherAddressesAbsentFromHead, 1)
})

test('missing file object is reported even though the name can still be checked', async (t) => {
  const f = repo(t)
  pair(f)
  hide(f, f.git('rev-parse', 'HEAD:README.md'))
  const report = await checkHistory(f.dir)
  code(report, 'missingBlob')
  assert.equal(report.current?.trackedFiles, 1)
  assert.equal(report.current?.sensitivePaths, 0)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
})

test('missing Git returns one sanitized diagnostic in both formats', (t) => {
  const f = repo(t)
  const env = { ...gitEnvironment(), PATH: join(f.root, 'no-binaries') }
  code(json([f.dir], 1, env), 'gitUnavailable')
  assert.match(command([f.dir], 1, env), /Git could not start/)
})

test('invalid repository, flags and remote-like input are rejected without echoing input', (t) => {
  const f = repo(t)
  f.put('nested/harmless')
  code(json([join(f.dir, 'nested')], 1), 'repository')
  code(json(['https://example.invalid/Orbit'], 1), 'repository')
  code(json(['\\\\Orbit\\share\\sensitive.pem'], 1), 'repository')
  code(json(['--max-commits', '0', f.dir], 1), 'usage')
  code(json(['--max-commits', '10001', f.dir], 1), 'usage')
  code(json(['--unknown-' + fictional], 1), 'usage')
  code(json([f.dir, f.dir], 1), 'usage')
  code(json([], 1), 'usage')
  assert.equal(command(['--version']).trim(), '0.3.0')
  assert.match(command(['--help']), /Exit 2/)
  assert.match(command(['--help']), /Git 2\.45 or newer/)
})

test('Git routing, replacement object stores and trace environment cannot redirect a check', (t) => {
  const f = repo(t)
  const alternate = repo(t)
  pair(f)
  const trace = join(f.root, 'unexpected-trace')
  const env = {
    ...gitEnvironment(),
    GIT_DIR: join(alternate.dir, '.git'),
    GIT_WORK_TREE: alternate.dir,
    GIT_COMMON_DIR: alternate.dir,
    GIT_OBJECT_DIRECTORY: alternate.dir,
    GIT_TRACE: trace,
    GIT_TRACE2_EVENT: trace,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'invalid-key',
    GIT_CONFIG_VALUE_0: marker,
    GIT_NO_LAZY_FETCH: '0',
    GIT_ALLOW_PROTOCOL: 'file',
  }
  const before = snapshot(f.root)
  assert.equal(json(['--', f.dir], 0, env).commitsExamined, 2)
  assert.equal(existsSync(trace), false)
  assert.deepEqual(snapshot(f.root), before)
})

test('unsupported alternate stores, gitfiles and config includes fail before following links', async (t) => {
  const f = repo(t)
  f.put('.git/objects/info/alternates', 'unused\n')
  code(await checkHistory(f.dir), 'layout')
  const g = repo(t)
  g.put('nested/.git', 'gitdir: ../.git\n')
  code(await checkHistory(join(g.dir, 'nested')), 'layout')
  g.put('.git/config', '[includeIf "gitdir:./"]\npath = unused\n')
  code(await checkHistory(g.dir), 'layout')
})

test('malformed local metadata never passes Git diagnostics through to users', (t) => {
  const f = repo(t)
  f.put('.git/config', '[bad ' + marker + ' ' + fictional + '\n')
  const report = json([f.dir], 1)
  assert.equal(report.status, 'error')
  assert.equal(report.current, null)
  assert.equal(report.historyIncludingHead, null)
  redacted(command([f.dir], 1))
})

test('an identity Git cannot classify makes the result incomplete', async (t) => {
  const f = repo(t)
  f.commit('not-an-email', noreply)
  const report = await checkHistory(f.dir)
  code(report, 'identity')
  assert.equal(report.current?.author, 'unknown')
  assert.equal(report.historyIncludingHead?.otherAddressesAbsentFromHead, null)
  assert.equal(report.historyIncludingHead?.committer.githubNoreply, 1)
})

test('the exact original HEAD snapshot must still exist at completion', (t) => {
  const f = repo(t)
  f.commit()
  const git = repository(f.dir, performance.now() + 10000)
  f.commit()
  assert.throws(
    () => git.verify(),
    (e) => e instanceof Stop && e.code === 'changed',
  )
})

test('a SHA-256 object store supports packed history and original paths', async (t) => {
  const f = repo(t, ['--object-format=sha256'])
  pair(f)
  f.git('repack', '-ad')
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 2)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
})

test('bare repository, symlink, gitlink and large blob count without reading file bodies', async (t) => {
  const f = repo(t, ['--bare'])
  const blob = f.invoke(['hash-object', '-w', '--stdin'], Buffer.alloc(limits.objectBytes + 1))
  const tree = f.invoke(
    ['mktree', '--missing'],
    [
      '100644 blob ' + blob + '\tlarge',
      '120000 blob ' + blob + '\tlink',
      '160000 commit ' + 'a'.repeat(40) + '\tmodule',
    ].join('\n') + '\n',
  )
  const tip = f.invoke(['commit-tree', tree], marker)
  f.git('update-ref', 'HEAD', tip)
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.current?.trackedFiles, 2)
  assert.equal(report.current?.submoduleLinks, 1)
})

test('oversized commit metadata stops before classifying a partial header', async (t) => {
  const f = repo(t)
  const tree = f.invoke(['mktree'], '')
  const tip = f.invoke(['commit-tree', tree], Buffer.alloc(limits.objectBytes, 65))
  f.git('update-ref', 'HEAD', tip)
  const report = await checkHistory(f.dir)
  code(report, 'objectLimit')
  assert.equal(report.commitsExamined, 0)
  assert.equal(report.current, null)
})

test('binary framing preserves newlines and distinct invalid UTF-8 path bytes', async (t) => {
  const f = repo(t)
  const blob = f.invoke(['hash-object', '-w', '--stdin'], marker)
  const record = (n: number) =>
    Buffer.concat([Buffer.from('100644 blob ' + blob + '\t.env.\n'), Buffer.from([n, 0])])
  const tree = f.invoke(['mktree', '-z'], Buffer.concat([record(254), record(255)]))
  const tip = f.invoke(['commit-tree', tree], 'author Echo <' + fictional + '> 0 +0000\n\n' + marker)
  f.git('update-ref', 'HEAD', tip)
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.current?.sensitivePaths, 2)
  assert.equal(report.historyIncludingHead?.distinctOtherAddresses, 0)
  redacted(JSON.stringify(report))
})

test('multiple batches, packed trees and >1,000 original commits stay in sync', async (t) => {
  const f = repo(t)
  const lines: string[] = []
  for (let i = 0; i < 1001; i++) {
    const address = i === 0 ? fictional : noreply
    lines.push(
      'commit refs/heads/main',
      'committer Orbit <' + address + '> 1620000000 +0000',
      'data 1',
      'x',
    )
    if (i === 0) {
      for (let n = 0; n < 600; n++) {
        const data = String(n)
        lines.push('M 100644 inline file' + n, 'data ' + data.length, data)
      }
      lines.push('M 100644 inline .env.archive', 'data 1', 'x')
    } else if (i === 1) lines.push('D .env.archive')
    lines.push('')
  }
  f.invoke(['fast-import', '--quiet'], lines.join('\n') + '\ndone\n')
  assert.equal(f.git('rev-list', '--count', 'HEAD'), '1001')
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.commitsExamined, 1001)
  assert.equal(report.current?.trackedFiles, 600)
  assert.equal(report.historyIncludingHead?.author.githubNoreply, 1000)
  assert.equal(report.historyIncludingHead?.otherAddressesAbsentFromHead, 1)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, 1)
})

test('nested tree depth stops explicitly without treating a partial tip as empty', async (t) => {
  const f = repo(t)
  f.invoke(
    ['fast-import', '--quiet'],
    [
      'commit refs/heads/main',
      'committer Orbit <' + noreply + '> 1620000000 +0000',
      'data 1',
      'x',
      'M 100644 inline ' + 'd/'.repeat(limits.depth + 1) + 'sample',
      'data 1',
      'x',
      '',
      'done',
      '',
    ].join('\n'),
  )
  const report = await checkHistory(f.dir)
  code(report, 'depthLimit')
  assert.equal(report.current?.trackedFiles, null)
  assert.equal(report.historyIncludingHead?.sensitivePathsAbsentFromHead, null)
})

test('wide trees at different prefixes stop at the configured entry budget', async (t) => {
  const f = repo(t)
  const blob = f.invoke(['hash-object', '-w', '--stdin'], marker)
  const leaves = Array.from({ length: 1000 }, (_, i) => '100644 blob ' + blob + '\tfile' + i + '\n')
  const sub = f.invoke(['mktree'], leaves.join(''))
  const dirs = Array.from({ length: 500 }, (_, i) => '040000 tree ' + sub + '\tdir' + i + '\n')
  const tree = f.invoke(['mktree'], dirs.join(''))
  const tip = f.invoke(['commit-tree', tree], marker)
  f.git('update-ref', 'HEAD', tip)
  const report = await checkHistory(f.dir)
  code(report, 'entryLimit')
  assert.equal(report.current?.trackedFiles, null)
})

test('changing only the noreply address still discloses a second identifier in history', async (t) => {
  const f = repo(t)
  f.commit('old-identity@users.noreply.github.com')
  f.commit()
  const report = await checkHistory(f.dir)
  assert.equal(report.status, 'complete')
  assert.equal(report.historyIncludingHead?.githubNoreplyAddressesAbsentFromHead, 1)
  assert.equal(report.historyIncludingHead?.otherAddressesAbsentFromHead, 0)
  assert.match(render(report), /Earlier commits/)
  redacted(render(report), ['old-identity'])
})

test('a valid but substituted loose commit fails its object ID check', async (t) => {
  const f = repo(t)
  const { first, tip } = pair(f)
  const path = (id: string) => join('.git', 'objects', id.slice(0, 2), id.slice(2))
  hide(f, tip)
  f.put(path(tip), readFileSync(join(f.dir, path(first))))
  const report = await checkHistory(f.dir)
  code(report, 'invalidObject')
  assert.equal(report.commitsExamined, 0)
})

test('signed continuation lines and message text cannot inject an identity or parent', () => {
  const raw = [
    'tree ' + 'a'.repeat(40),
    'author Fictional <' + noreply + '> 0 +0000',
    'committer Orbit <noreply@github.com> 0 +0000',
    'gpgsig beginning',
    ' parent ' + 'b'.repeat(40),
    ' author private <' + fictional + '> 0 +0000',
    '',
    'parent ' + 'c'.repeat(40),
  ].join('\n')
  const result = parseCommit(Buffer.from(raw), 40)
  assert.deepEqual(result.parents, [])
  assert.equal(result.author.kind, 'githubNoreply')
  assert.equal(result.committer.kind, 'githubNoreply')
})

test('malformed tree and commit framing, invalid IDs and long paths fail closed', () => {
  const id = Buffer.alloc(20, 12)
  const name = Buffer.concat([Buffer.from('100644 name\0'), id])
  for (const bytes of [Buffer.from('invalid'), name.subarray(0, -1), Buffer.concat([name, name])])
    assert.throws(() => [...treeEntries(bytes, 40, '')], Stop)
  assert.throws(() => [...treeEntries(name, 40, 'a'.repeat(4096))], Stop)
  assert.throws(() => parseCommit(Buffer.from('tree HEAD\n\nbad'), 40), Stop)
  assert.throws(
    () => parseCommit(Buffer.from('tree ' + 'a'.repeat(40) + '\nparent --all\n\nbad'), 40),
    Stop,
  )
  assert.equal(sensitivePath('a/.env.sample'), true)
  assert.equal(sensitivePath('a/.environment'), false)
})
