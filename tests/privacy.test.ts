import { describe, it, expect, vi } from 'vitest'
import { scan, inspect, displayPath } from '../src/scan'
import { assemble, defaults, summary } from '../src/model'
import { sample } from '../src/sample'
import { MAX_TEXT } from '../src/paths'
const enc = new TextEncoder()
const text = (value: string, path = 'index.ts') => inspect(path, enc.encode(value))

describe('privacy hints', () => {
  it.each([
    ['credentials.json', 'name'],
    ['.env.local', 'name'],
    ['.env', 'name'],
    ['cert.pem', 'name'],
    ['.ssh/id_ed25519', 'name'],
    ['.npmrc', 'name'],
    ['client/internal/plan.md', 'note'],
    ['dev-notes.md', 'note'],
  ])('excludes %s without exposing contents', (path, kind) => {
    const f = text('fictional private value', path)
    expect(f.findings.some((hit) => hit.kind === kind)).toBe(true)
    expect(f.preview).not.toContain('fictional')
    expect(defaults([f]).size).toBe(0)
  })
  it.each([
    ['const apiKey = "sample_placeholder";', 'credential'],
    ['{"password":"sample_placeholder"}', 'credential'],
    ['Authorization: Bearer example_only', 'credential'],
    ['-----BEGIN PRIVATE KEY-----\nexample_placeholder\n-----END PRIVATE KEY-----', 'credential'],
    ['redis://fakeuser:fakevalue@example.invalid', 'credential'],
    ['alex+demo@example.invalid', 'email'],
    ['C:\\Users\\Test\\Demo', 'path'],
    ['D:/work/local', 'path'],
    ['\\\\fileserver\\team\\demo', 'path'],
    ['path="/home/fictional/work"', 'path'],
    ['/Users/person/file', 'path'],
    ['Private note: example only', 'note'],
  ])('masks matched %s at the original line', (value, kind) => {
    const f = text('first\r\n' + value + '\r\nlast')
    expect(f.findings).toContainEqual({ kind, line: 2 })
    expect(f.preview).toContain('[masked')
    expect(assemble([f])).not.toContain(value)
    expect(new TextDecoder().decode(f.bytes)).toBe('first\r\n' + value + '\r\nlast')
  })
  it('protects labels and assembled paths containing an email address', () => {
    const f = text('hello', 'docs/fiction@example.invalid.md')
    expect(displayPath(f.path)).toBe('docs/[masked name]')
    expect(assemble([f])).not.toContain('@')
    expect(defaults([f]).size).toBe(0)
  })
  it('disambiguates names that mask to identical strings', async () => {
    const files = await scan(
      ['first', 'second'].map((a) => ({
        path: a + '@example.invalid.txt',
        file: new File(['demo'], 'test'),
      })),
      () => {},
    )
    expect(files[0].maskedPath).not.toBe(files[1].maskedPath)
    expect(assemble(files)).not.toContain('@')
  })
  it('does not treat URL schemes, relative paths or ordinary source as Windows paths', () => {
    const f = text(
      'https://example.invalid/docs\n<svg xmlns="http://www.w3.org/2000/svg"/>\n./src/main.ts',
    )
    expect(f.findings).toEqual([])
  })
  it('treats non-text, invalid UTF-8 and over-limit data as unscanned', () => {
    const items = [new Uint8Array([97, 0, 65]), new Uint8Array([255]), new Uint8Array(MAX_TEXT + 1)].map(
      (data, i) => inspect(String(i), data),
    )
    expect(items.map((f) => f.status)).toEqual(['binary', 'binary', 'large'])
    expect(defaults(items).size).toBe(0)
    expect(assemble(items)).toBe('')
    expect(text('a'.repeat(MAX_TEXT)).status).toBe('text')
    expect(text('\n'.repeat(20000)).status).toBe('complex')
    expect(text('token=demo\n'.repeat(101)).status).toBe('complex')
  })
  it('builds every demo finding and simulation from fixture data', async () => {
    const files = await scan(sample().files, () => {})
    const start = defaults(files)
    const stats = summary(files, start)
    expect(stats.selected).toHaveLength(10)
    expect(stats.ai).toHaveLength(10)
    expect(stats.github).toHaveLength(12)
    expect(stats.excluded).toBe(3)
    expect(stats.totalFindings).toBe(5)
    expect(stats.findings).toBe(0)
    expect(stats.unscanned.map((f) => f.path)).toEqual(['public/texture.bin'])
    expect(files.find((f) => f.path === '.env.local')?.findings.map((h) => h.kind)).toEqual([
      'name',
      'credential',
    ])
    start.delete('README.md')
    start.add('public/texture.bin')
    start.add('notes.md')
    const after = summary(files, start)
    expect(after.selected).toHaveLength(11)
    expect(after.ai).toHaveLength(10)
    expect(after.github).toEqual(stats.github)
    expect(after.totalFindings).toBe(5)
    expect(after.findings).toBe(3)
    expect(assemble(after.ai)).not.toMatch(/README\.md|texture\.bin|aria|Users/)
  })
  it('never reads Git metadata and rejects incomplete or failed reads', async () => {
    const git = new File(['unread'], 'config')
    const read = vi.spyOn(git, 'arrayBuffer').mockRejectedValue(new Error('unreadable'))
    const result = await scan([{ path: '.git/config', file: git }], () => {})
    expect(read).not.toHaveBeenCalled()
    expect(result[0].status).toBe('git')
    expect(result[0].bytes).toHaveLength(0)
    await expect(scan([{ path: 'other', file: git }], () => {})).rejects.toThrow()
    read.mockResolvedValue(new ArrayBuffer(1))
    await expect(scan([{ path: 'other', file: git }], () => {})).rejects.toThrow()
  })
})
