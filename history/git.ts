import { isUtf8 } from 'node:buffer'
import { spawn, spawnSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { limits, Stop } from './report.ts'

const flags = ['--no-pager', '--no-optional-locks', '--no-lazy-fetch', '--no-replace-objects']
const nullFile = process.platform === 'win32' ? 'NUL' : '/dev/null'

// Do not inherit Git routing, tracing, configuration, credential or object-store overrides.
export function gitEnvironment(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '',
    SystemRoot: process.env.SystemRoot,
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: nullFile,
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: '',
    GIT_NO_LAZY_FETCH: '1',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_OPTIONAL_LOCKS: '0',
  }
}

function stat(file: string) {
  const info = lstatSync(file, { throwIfNoEntry: false })
  if (info?.isSymbolicLink()) throw new Stop('layout')
  return info
}

function smallFile(file: string) {
  const info = stat(file)
  if (!info) return null
  if (!info.isFile()) throw new Stop('layout')
  if (info.size > limits.objectBytes) throw new Stop('objectLimit')
  return readFileSync(file, 'latin1')
}

// Require an explicit root. In particular, no Git discovery in an enclosing checkout,
// gitfiles pointing elsewhere, alternate object stores or external config includes.
function directory(input: string) {
  if (!input || /^(?:[\\/]{2}|[a-z][\w+.-]*:\/\/)/i.test(input)) throw new Stop('repository')
  const path = resolve(input)
  if (/^[\\/]{2}/.test(path) || !stat(path)?.isDirectory()) throw new Stop('repository')
  const root = realpathSync.native(path)
  if (/^[\\/]{2}/.test(root)) throw new Stop('layout')
  const dot = join(root, '.git')
  const dir = stat(dot) ? dot : root
  if (!stat(dir)?.isDirectory() || stat(join(dir, 'commondir'))) throw new Stop('layout')
  for (const name of ['objects', 'refs']) {
    if (!stat(join(dir, name))?.isDirectory()) throw new Stop('repository')
  }
  if (!stat(join(dir, 'HEAD'))?.isFile()) throw new Stop('head')
  for (const name of ['packed-refs', 'refs/heads', 'objects/pack', 'objects/info', 'info', 'reftable'])
    stat(join(dir, name))
  if (stat(join(dir, 'objects/info/alternates'))) throw new Stop('layout')
  for (const name of ['config', 'config.worktree']) {
    const source = (smallFile(join(dir, name)) ?? '').replace(/\\\r?\n/g, '')
    if (/\[\s*include(?:if)?\b|^\s*worktree\s*=/im.test(source)) throw new Stop('layout')
  }
  return dir
}

export function remaining(deadline: number) {
  const ms = Math.ceil(deadline - performance.now())
  if (ms <= 0) throw new Stop('timeout')
  return ms
}

export function repository(input: string, deadline: number) {
  const options = { cwd: import.meta.dirname, env: gitEnvironment(), windowsHide: true }
  function run(
    args: string[],
    allowed = [0],
    failure: 'gitUnsupported' | 'gitRead' | 'head' = 'gitRead',
  ) {
    const result = spawnSync('git', [...flags, ...args], {
      ...options,
      timeout: remaining(deadline),
      maxBuffer: 64 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const error = result.error as NodeJS.ErrnoException | undefined
    if (error?.code === 'ENOENT' || error?.code === 'EACCES') throw new Stop('gitUnavailable')
    if (error?.code === 'ETIMEDOUT') throw new Stop('timeout')
    // show-ref diagnoses missing refs even for expected nonzero exits.
    const failedLookup = result.status !== 0 && args.includes('show-ref')
    if (
      result.error ||
      result.status === null ||
      !allowed.includes(result.status) ||
      (!failedLookup && result.stderr.length)
    )
      throw new Stop(failure)
    return { status: result.status, line: result.stdout.toString('latin1').replace(/\n$/, '') }
  }

  let dir: string
  try {
    dir = directory(input)
  } catch (error) {
    throw error instanceof Stop ? error : new Stop('repository')
  }
  run(['--version'], [0], 'gitUnsupported')
  const local = [
    '--git-dir=' + dir,
    '-c',
    'core.fsmonitor=false',
    '-c',
    'core.hooksPath=' + nullFile,
    '-c',
    'core.commitGraph=false',
    '-c',
    'protocol.allow=never',
  ]
  function snapshot() {
    const shallow = smallFile(join(dir, 'shallow'))
    const symbolic = run([...local, 'symbolic-ref', '--quiet', 'HEAD'], [0, 1], 'head')
    // Revision shorthand can fall back to a tag named HEAD on an unborn branch.
    // Require the exact pseudoref even when another ref would resolve successfully.
    const tip = run([...local, 'show-ref', '--verify', '--hash', 'HEAD'], [0, 1, 128], 'head')
    if (symbolic.status === 0 && !symbolic.line.startsWith('refs/heads/')) throw new Stop('head')
    let unavailable = false
    if (tip.status !== 0) {
      if (tip.line) throw new Stop('head')
      unavailable = true
      if (symbolic.status === 0) {
        const ref = Buffer.from(symbolic.line, 'latin1')
        if (!isUtf8(ref)) throw new Stop('head')
        unavailable =
          run([...local, 'show-ref', '--exists', ref.toString('utf8')], [0, 2], 'head').status === 0
      }
    } else if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(tip.line) || /^0+$/.test(tip.line))
      throw new Stop('head')
    const boundary = new Set((shallow ?? '').split(/\r?\n/).filter(Boolean))
    for (const id of boundary) {
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id) || (tip.line && id.length !== tip.line.length))
        throw new Stop('gitRead')
    }
    return { ref: symbolic.line, id: tip.line, unavailable, boundary, shallow }
  }
  const first = snapshot()
  return {
    head:
      !first.id && !first.unavailable
        ? ('unborn' as const)
        : first.ref
          ? ('branch' as const)
          : ('detached' as const),
    id: first.id,
    unavailable: first.unavailable,
    // Even an empty shallow marker is classified as shallow by Git.
    shallow: first.shallow !== null,
    boundary: first.boundary,
    objects: () => spawn('git', [...flags, ...local, 'cat-file', '--batch-command'], options),
    verify() {
      const last = snapshot()
      if (
        first.id !== last.id ||
        first.ref !== last.ref ||
        first.shallow !== last.shallow ||
        first.unavailable !== last.unavailable
      )
        throw new Stop('changed')
    },
  }
}
