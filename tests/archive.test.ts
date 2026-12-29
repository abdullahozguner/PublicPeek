import { describe, it, expect } from 'vitest'
import { unzipSync } from 'fflate'
import { checkManifest, normalize, MAX_TOTAL, MAX_FILES } from '../src/paths'
import { archive } from '../src/archive'
import { inspect, scan } from '../src/scan'
import { defaults } from '../src/model'
import { fromPicker } from '../src/imports'
import { fixture, sample } from '../src/sample'

describe('portable manifests', () => {
  it.each([
    '',
    '../evil',
    'a/../b',
    'a\\..\\b',
    '/absolute',
    'd:/abs',
    'C:drive',
    '\\\\unc\\p',
    'x/',
    'a//b',
    './b',
    'a/.',
    'a:stream',
    'a\u0000b',
    'a\u202eb',
    'd /p',
    'a.',
    'a/CON.txt',
    'a/com1.py',
    '..／x',
    '．．/x',
    'x'.repeat(256),
    'a/'.repeat(40) + 'b',
  ])('rejects %s', (p) => {
    expect(() => normalize(p)).toThrow()
  })
  it.each([
    ['e\u0301.ts', 'é.ts'],
    ['main.ts', 'MAIN.TS'],
    ['a/b', 'a/b'],
    ['A', 'a/b'],
    ['F/data', 'f'],
    ['demo', 'ｄｅｍｏ'],
  ])('rejects collisions %s and %s', (a, b) => {
    expect(() => checkManifest([a, b].map((path) => ({ path, size: 0 })))).toThrow(/Duplicate/)
  })
  it('keeps Windows-style relative paths and drops only the root', () => {
    const file = Object.assign(new File(['example'], 'name.txt'), {
      webkitRelativePath: 'tiny\\folder\\name.txt',
    })
    expect(fromPicker([file]).files[0].path).toBe('folder/name.txt')
    expect(normalize('folder\\.hidden')).toBe('folder/.hidden')
    expect(fromPicker([new File([], 'one.txt')]).flat).toBe(true)
    expect(() => fromPicker([file, new File([], 'two')])).toThrow(/Mixed/)
    expect(() => fromPicker([])).toThrow()
    expect(() =>
      fromPicker([Object.assign(new File([], 'config'), { webkitRelativePath: '.git/config' })]),
    ).toThrow(/Git metadata/)
  })
  it('enforces byte and count limits before reading', () => {
    checkManifest([{ path: 'x', size: MAX_TOTAL }])
    expect(() => checkManifest([{ path: 'x', size: MAX_TOTAL + 1 }])).toThrow(/32 MiB/)
    expect(() =>
      checkManifest(Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ path: String(i), size: 0 }))),
    ).toThrow(/1,500/)
  })
  it.each(['.git/config', '.GIT', 'sub/.Git/HEAD', 'git~1/a', '．git/hooks/pre-commit'])(
    'blocks %s at export',
    (path) => {
      expect(() => archive([inspect(path, new Uint8Array())], new Set([path]))).toThrow()
    },
  )
})
describe('exact ZIP', () => {
  it('rejects empty, incomplete, duplicate and truncated selection', () => {
    const x = inspect('x', new Uint8Array([12]))
    expect(() => archive([x], new Set())).toThrow()
    expect(() => archive([x], new Set(['x', 'missing']))).toThrow()
    expect(() => archive([{ ...x, size: 2 }], new Set(['x']))).toThrow()
    expect(() => archive([x, x], new Set(['x']))).toThrow()
  })
  it('round trips odd names, Unicode forms, binary bytes, BOM and line endings', () => {
    const files = ['.dot', '目录/ı.txt', 'e\u0301.ts', 'empty', 'binary.dat', 'constructor'].map(
      (p, i) =>
        inspect(p, i === 3 ? new Uint8Array() : new Uint8Array([239, 187, 191, i, 255, 0, 13, 10])),
    )
    const selected = new Set(files.map((f) => f.path))
    const zip = archive(files, selected)
    expect(zip).toEqual(archive(files, selected))
    const unpacked = unzipSync(zip)
    expect(Object.keys(unpacked)).toEqual([...selected])
    for (const f of files) expect(unpacked[f.path]).toEqual(f.bytes)
  })
  it('reopens the full demo selection and compares each entry to independent source bytes', async () => {
    const files = await scan(sample().files, () => {})
    const chosen = defaults(files)
    chosen.delete('src/App.tsx')
    chosen.add('public/texture.bin')
    const zip = archive(files, chosen)
    const actual = unzipSync(zip)
    expect(Object.keys(actual).sort()).toEqual([...chosen].sort())
    for (const [name, payload] of fixture) {
      if (!chosen.has(name)) expect(Object.hasOwn(actual, name)).toBe(false)
      else
        expect(actual[name]).toEqual(
          typeof payload === 'string' ? new TextEncoder().encode(payload) : new Uint8Array(payload),
        )
    }
    expect(new TextDecoder().decode(zip)).not.toMatch(
      /example_placeholder_value|aria@example.invalid|<h1>Orbit/,
    )
  })
})
