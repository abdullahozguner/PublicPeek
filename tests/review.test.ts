import { describe, it, expect } from 'vitest'
import { reviewSelection, defaults, assemble, summary } from '../src/model'
import { inspect, scan, fileLabel } from '../src/scan'
import { sample } from '../src/sample'
const text = (path: string, value: string) => inspect(path, new TextEncoder().encode(value))
const normal = text('src/main.ts', 'export const version = 1')
const env = text('.env.local', 'TOKEN=fixture\nEMAIL=demo@example.invalid')
const binary = inspect('texture.bin', new Uint8Array([0, 1, 2]))
const both = inspect('secrets.bin', new Uint8Array([0, 1, 2]))
const files = [normal, binary, env, both]
describe('ZIP review counts', () => {
  it('keeps Git metadata out of the review even if passed an invalid selection', async () => {
    const files = await scan([{ path: '.git/config', file: new File(['dummy'], 'config') }], () => {})
    const selected = new Set(['.git/config'])
    const view = reviewSelection(files, selected)
    expect(view.included).toEqual([])
    expect(view.excluded).toEqual(files)
    expect(view.affected).toBe(0)
    expect(view.textFiles).toBe(0)
    expect(summary(files, selected).selected).toEqual([])
  })
  it('reports multiple matches on one file as one affected file', () => {
    expect(env.findings.length).toBeGreaterThan(1)
    expect(reviewSelection(files, new Set([env.path]))).toMatchObject({
      withFindings: 1,
      unscanned: 0,
      affected: 1,
      both: 0,
    })
  })
  it('shows both reasons once each and counts the file only once', () => {
    expect(reviewSelection(files, new Set([both.path]))).toMatchObject({
      withFindings: 1,
      unscanned: 1,
      affected: 1,
      both: 1,
      textFiles: 0,
    })
  })
  it('orders attention items first without changing the source order', () => {
    const chosen = new Set(files.map((f) => f.path))
    const stats = reviewSelection(files, chosen)
    expect(stats).toMatchObject({ withFindings: 2, unscanned: 2, both: 1, affected: 3, textFiles: 2 })
    expect(stats.included).toEqual([env, both, binary, normal])
    expect(stats.excluded).toEqual([])
    expect(files).toEqual([normal, binary, env, both])
  })
  it('partitions every subset and leaves excluded hints out of totals', () => {
    for (let mask = 0; mask < 16; mask++) {
      const chosen = new Set(files.filter((_, i) => mask & (1 << i)).map((f) => f.path))
      const view = reviewSelection(files, chosen)
      expect(view.included.length).toBe(chosen.size)
      expect(view.excluded.length).toBe(4 - chosen.size)
      expect(new Set([...view.included, ...view.excluded])).toEqual(new Set(files))
      expect(view.affected).toBe(
        Number(chosen.has(env.path)) + Number(chosen.has(binary.path)) + Number(chosen.has(both.path)),
      )
      expect(view.withFindings + view.unscanned - view.both).toEqual(view.affected)
    }
  })
  it('keeps names masked and disambiguated while allowing an exact exclusion', async () => {
    const entries = await scan(
      ['one', 'two'].map((s) => ({
        path: s + '@example.invalid.md',
        file: new File(['sample'], 'demo'),
      })),
      () => {},
    )
    const view = reviewSelection(entries, new Set([entries[1].path]))
    expect(view.maskedNames).toBe(true)
    expect(fileLabel(view.included[0])).not.toContain('@')
    expect(fileLabel(view.included[0])).not.toEqual(fileLabel(view.excluded[0]))
    expect(assemble(view.included)).not.toContain('@')
  })
  it('updates ZIP and text independently of the sample GitHub snapshot', async () => {
    const sampleFiles = await scan(sample().files, () => {})
    const chosen = defaults(sampleFiles)
    chosen.add('.env.local').add('public/texture.bin')
    const before = reviewSelection(sampleFiles, chosen)
    expect(before).toMatchObject({ affected: 2, textFiles: 11 })
    expect(before.included.length).toBe(12)
    chosen.delete('.env.local')
    const after = reviewSelection(sampleFiles, chosen)
    expect(after).toMatchObject({ affected: 1, withFindings: 0, unscanned: 1, textFiles: 10 })
    expect(after.included.length).toBe(11)
    expect(assemble(after.included)).not.toMatch(/\.env\.local ---|texture\.bin/)
    expect(summary(sampleFiles, chosen).github.length).toBe(12)
  })
})
