// Only the demo and tests import this module. No fixture writes are part of the scanner.
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { gitEnvironment } from '../history/git.ts'

export const noreply = '123456+orbit-demo@users.noreply.github.com'
export const fictional = 'orbit-fixture@example.invalid'
export const marker = 'ORBIT_SYNTHETIC_MARKER'

// The browser regression captures use the same final snapshot, without any Git metadata.
export const demoFiles = {
  'README.md': '# Orbit Kit\n\nSmall utilities for local time displays.\n',
  'docs/usage.md': '# Usage\n\nChoose a clock format, then pass in a date.\n',
  'docs/changes.md': '# Changes\n\nAdded a compact display.\n',
  'src/index.ts': "export { clock } from './clock'\n",
  'src/clock.ts': 'export const clock = (date: Date) => date.toISOString().slice(11, 16)\n',
  'src/styles.css': 'time { font-variant-numeric: tabular-nums; }\n',
  'tests/clock.test.ts':
    "import { clock } from '../src/clock'\nconsole.assert(clock(new Date(0)) === '00:00')\n",
  'index.html': '<!doctype html><title>Orbit Kit</title><time>12:00</time>\n',
  'package.json': '{"name":"orbit-kit","private":true}\n',
  'tsconfig.json': '{"compilerOptions":{"strict":true}}\n',
}

export function fixture(init: string[] = []) {
  const base = realpathSync.native(tmpdir())
  const root = mkdtempSync(join(base, 'publicpeek-synthetic-'))
  const dir = join(root, 'Orbit 東京')
  const cleanup = () => {
    const actual = realpathSync.native(root)
    if (
      actual !== root ||
      dirname(actual) !== base ||
      !/^publicpeek-synthetic-\w{6}$/.test(basename(actual))
    )
      throw new Error('Unexpected fixture root.')
    rmSync(actual, { recursive: true, force: true, maxRetries: 3 })
  }
  function invoke(args: string[], input?: string | Buffer, author = noreply, committer = author) {
    const result = spawnSync(
      'git',
      ['-c', 'core.autocrlf=false', '-c', 'core.hooksPath=.git/no-hooks', ...args],
      {
        cwd: dir,
        windowsHide: true,
        input,
        env: {
          ...gitEnvironment(),
          GIT_AUTHOR_NAME: 'Orbit Fictional Author',
          GIT_COMMITTER_NAME: 'Orbit Fictional Committer',
          GIT_AUTHOR_EMAIL: author,
          GIT_COMMITTER_EMAIL: committer,
          GIT_AUTHOR_DATE: '2026-01-01T12:00:00Z',
          GIT_COMMITTER_DATE: '2026-01-01T12:00:00Z',
        },
      },
    )
    if (result.status !== 0) throw new Error('Synthetic Git setup failed at ' + args[0] + '.')
    return result.stdout.toString().trim()
  }
  const git = (...args: string[]) => invoke(args)
  function put(name: string, data: string | Buffer = marker) {
    const target = resolve(dir, name)
    if (!target.startsWith(join(dir, '/'))) throw new Error('Unexpected fixture path.')
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, data)
  }
  function commit(author = noreply, committer = author) {
    git('add', '-A', '-f', '--', '.')
    invoke(['commit', '--quiet', '--allow-empty', '-m', marker], undefined, author, committer)
    return git('rev-parse', 'HEAD')
  }
  try {
    mkdirSync(dir)
    git('init', '--quiet', '--template=', '--initial-branch=main', ...init)
    return { dir, root, git, invoke, put, commit, cleanup }
  } catch (error) {
    cleanup()
    throw error
  }
}
