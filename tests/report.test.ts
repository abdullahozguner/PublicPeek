import { describe, expect, it } from 'vitest'
import demo from '../docs/m2.1/demo.json'
import limited from '../docs/m2.1/limited.json'
import { messages, reportShape, type Code } from '../history/schema'
import { decodeReport, maxReportBytes } from '../src/historyReport'

const encode = (source: string) => new TextEncoder().encode(source)
const bytes = (obj: unknown) => encode(JSON.stringify(obj))
const read = (obj: unknown) => decodeReport(bytes(obj))
const issue = (code: Code) => ({ code, message: messages[code] })
const { after, before, control } = demo
const reject = (input: unknown) => expect(() => read(input)).toThrow('Invalid history report')

describe('single redacted report', () => {
  it('preserves 625 two-commit combinations of repeated, mixed and unavailable identities', () => {
    // Build an independent set model for each pair of author/committer slots.
    const classify = (n: number) => (n === 4 ? 'unknown' : n < 2 ? 'githubNoreply' : 'other')
    const tally = (ids: number[]) => ({
      githubNoreply: ids.filter((i) => i < 2).length,
      other: ids.filter((i) => i === 2 || i === 3).length,
      unknown: ids.filter((i) => i === 4).length,
    })
    for (let index = 0; index < 625; index++) {
      const ids = [0, 1, 2, 3].map((slot) => Math.floor(index / 5 ** slot) % 5)
      const tip = ids.slice(0, 2)
      const seen = [...new Set(ids)]
      const distinct = (kind: string) => seen.filter((i) => classify(i) === kind)
      const earlier = (kind: string) =>
        tip.includes(4) ? null : distinct(kind).filter((i) => !tip.includes(i)).length
      const history = {
        ...control.historyIncludingHead,
        author: tally([ids[0], ids[2]]),
        committer: tally([ids[1], ids[3]]),
        distinctGithubNoreplyAddresses: distinct('githubNoreply').length,
        githubNoreplyAddressesAbsentFromHead: earlier('githubNoreply'),
        distinctOtherAddresses: distinct('other').length,
        otherAddressesAbsentFromHead: earlier('other'),
      }
      const result = read({
        ...control,
        current: { ...control.current, author: classify(ids[0]), committer: classify(ids[1]) },
        historyIncludingHead: history,
        status: ids.includes(4) ? 'incomplete' : 'complete',
        issues: ids.includes(4) ? [issue('identity')] : [],
      })
      expect(result.historyIncludingHead).toEqual(history)
    }
  })
  it.each([before, after, control, limited])(
    'reads an archived v0.2.1 $status output with $commitsExamined examined',
    (r) => {
      const view = read(r)
      expect(view.current).toEqual(r.current)
      expect(view.historyIncludingHead).toEqual(r.historyIncludingHead)
      expect(view.status).toBe(r.status)
      expect(view.codes).toEqual(r.issues.map((i) => i.code))
      expect(view.limit).toBe(r.limits.commits)
      expect(Object.keys(view).sort()).toEqual(
        [
          'version',
          'status',
          'head',
          'shallow',
          'commitsExamined',
          'current',
          'historyIncludingHead',
          'limit',
          'codes',
        ].sort(),
      )
      expect(JSON.stringify(view)).not.toContain('message')
      expect(read({ ...r, version: '0.2.2' })).toEqual({ ...view, version: '0.2.2' })
      expect(read({ ...r, version: '0.3.0-rc.1' })).toEqual({ ...view, version: '0.3.0-rc.1' })
      expect(read({ ...r, version: '0.4.0' })).toEqual({ ...view, version: '0.4.0' })
      expect(read({ ...r, version: '0.3.0' })).toEqual({ ...view, version: '0.3.0' })
    },
  )
  it.each(['0.3.0-rc.2', '0.3.0+local', '0.3.1', '0.4.1', 'v0.3.0', '0.3.0 ', '0.3.0\u0000'])(
    'rejects unreviewed producer %j even for a valid schema 1 report',
    (version) => reject({ ...after, version }),
  )
  it('supports utf-8 BOM, spaces, newlines and exactly 64 KiB', () => {
    const exact = encode(JSON.stringify(after).padEnd(maxReportBytes, ' '))
    expect(decodeReport(exact)).toEqual(read(after))
    expect(decodeReport(encode('\ufeff' + JSON.stringify(after, null, 2) + '\r\n'))).toEqual(read(after))
    expect(() => decodeReport(encode(JSON.stringify(after).padEnd(maxReportBytes + 1, ' ')))).toThrow()
  })
  it('allows object fields in any order', () => {
    expect(read(Object.fromEntries(Object.entries(after).reverse()))).toEqual(read(after))
  })
  it('preserves unknown address and path comparisons rather than substituting zero', () => {
    const view = read({
      ...before,
      status: 'incomplete',
      current: {
        author: 'unknown',
        committer: 'other',
        trackedFiles: null,
        submoduleLinks: null,
        sensitivePaths: null,
      },
      historyIncludingHead: {
        ...before.historyIncludingHead,
        author: { unknown: 1, other: 0, githubNoreply: 0 },
        sensitivePathsAbsentFromHead: null,
        githubNoreplyAddressesAbsentFromHead: null,
        otherAddressesAbsentFromHead: null,
      },
      issues: [issue('identity'), issue('missingTree')],
    })
    expect(view.historyIncludingHead?.sensitivePathsAbsentFromHead).toBeNull()
    expect(view.historyIncludingHead?.otherAddressesAbsentFromHead).toBeNull()
    expect(view.current?.trackedFiles).toBeNull()
  })
  it('accepts two distinct addresses of one kind at HEAD and distinct addresses across earlier commits', () => {
    const separate = {
      ...control,
      historyIncludingHead: {
        ...control.historyIncludingHead,
        distinctGithubNoreplyAddresses: 4,
        githubNoreplyAddressesAbsentFromHead: 2,
      },
    }
    expect(read(separate).historyIncludingHead?.distinctGithubNoreplyAddresses).toBe(4)
    expect(
      read({
        ...after,
        head: 'detached',
        shallow: true,
        status: 'incomplete',
        issues: [issue('shallow')],
      }).head,
    ).toBe('detached')
  })
  it('checks the difference between an attempted and an examined commit', () => {
    const report = {
      ...limited,
      limits: { ...limited.limits, commits: 2 },
      issues: [issue('missingCommit'), issue('commitLimit')],
    }
    expect(read(report).commitsExamined).toBe(1)
    reject({ ...report, issues: [issue('commitLimit')] })
    reject({ ...report, limits: limited.limits })
  })
  it('accepts no-result states without inventing totals', () => {
    const base = reportShape('0.2.2')
    expect(read({ ...base, status: 'empty', head: 'unborn', shallow: false }).current).toBeNull()
    expect(
      read({
        ...base,
        status: 'incomplete',
        head: 'branch',
        shallow: false,
        issues: [issue('missingCommit')],
      }).historyIncludingHead,
    ).toBeNull()
    expect(read({ ...base, status: 'error', issues: [issue('repository')] }).status).toBe('error')
  })
})

describe('closed schema', () => {
  it('rejects inconsistent evidence of interrupted tree checks', () => {
    reject({ ...limited, issues: [issue('missingTree')] })
    reject({
      ...after,
      status: 'incomplete',
      issues: [issue('timeout')],
      current: { ...after.current, trackedFiles: null, submoduleLinks: null, sensitivePaths: null },
      historyIncludingHead: { ...after.historyIncludingHead, sensitivePathsAbsentFromHead: null },
    })
    reject({
      ...reportShape('0.2.2'),
      head: 'unborn',
      shallow: false,
      status: 'incomplete',
      issues: [issue('invalidObject')],
    })
  })
  // Delete each property in turn. Then add a stray field to every object.
  it('detects missing and extra fields throughout a complete and partial report', () => {
    function visit(node: object, root: object) {
      if (Array.isArray(node)) {
        for (const value of node) if (typeof value === 'object') visit(value, root)
        return
      }
      const entries = Object.entries(node)
      Object.assign(node, { unexpected: 'RAW_FIXTURE' })
      reject(root)
      Reflect.deleteProperty(node, 'unexpected')
      for (const [key, value] of entries) {
        Reflect.deleteProperty(node, key)
        reject(root)
        Object.assign(node, { [key]: value })
        if (value && typeof value === 'object') visit(value, root)
      }
    }
    for (const item of [after, limited]) {
      const copy = structuredClone(item)
      visit(copy, copy)
    }
  })
  it.each(
    [
      null,
      false,
      '',
      1,
      {},
      [],
      [after],
      demo,
      { ...after, version: '0.2.3' },
      { ...after, schemaVersion: '1' },
      { ...after, schemaVersion: 2 },
      { ...after, version: ['0.2.1'] },
      { ...after, head: 'HEAD' },
      { ...after, head: 'unknown' },
      { ...after, head: 'unborn' },
      { ...after, status: 'pass' },
      { ...after, status: 'incomplete' },
      { ...after, status: 'error' },
      { ...after, status: 'empty' },
      { ...after, shallow: true },
      { ...after, shallow: null },
      { ...after, current: null },
      { ...after, historyIncludingHead: null },
      { ...after, scope: 'RAW_FIXTURE' },
      { ...after, cautions: [] },
      { ...after, excluded: ['other'] },
      { ...after, commitsExamined: '2' },
      { ...after, commitsExamined: 0 },
      { ...after, commitsExamined: 3 },
      { ...after, limits: { ...after.limits, commits: 1 } },
      { ...after, limits: { ...after.limits, commits: 10001 } },
      { ...after, limits: { ...after.limits, pathBytes: 1 } },
      { ...limited, issues: null },
      { ...limited, issues: [] },
      { ...limited, status: 'complete' },
      { ...limited, issues: [...limited.issues, ...limited.issues] },
      { ...limited, issues: [issue('shallow')] },
      { ...limited, issues: [issue('identity')] },
      { ...limited, issues: [issue('usage')] },
      { ...limited, issues: [issue('commitLimit'), issue('failed')] },
      { ...limited, issues: [{ ...limited.issues[0], code: 'toString' }] },
      { ...limited, issues: [{ ...limited.issues[0], code: '__proto__' }] },
      { ...limited, issues: [{ ...limited.issues[0], code: 'newCode' }] },
      { ...limited, issues: [{ ...limited.issues[0], message: '<img src="RAW_FIXTURE">' }] },
      {
        ...limited,
        issues: [issue('missingTree')],
        current: { ...limited.current, trackedFiles: null },
      },
    ].map((value, index) => ({ value, index })),
  )('rejects invalid root or diagnostic $index', ({ value }) => reject(value))
  it.each(
    [
      { otherAddressesAbsentFromHead: null },
      { githubNoreplyAddressesAbsentFromHead: null },
      { sensitivePathsAbsentFromHead: null },
      { sensitivePathsAbsentFromHead: 2 },
      { distinctSensitivePaths: 500001, sensitivePathsAbsentFromHead: 500001 },
      { distinctSensitivePaths: 500000, sensitivePathsAbsentFromHead: 500000 },
      { distinctOtherAddresses: 0 },
      { distinctOtherAddresses: 2 },
      { distinctOtherAddresses: 3 },
      { distinctGithubNoreplyAddresses: 0 },
      { githubNoreplyAddressesAbsentFromHead: 1 },
      { otherAddressesAbsentFromHead: 2 },
      { otherAddressesAbsentFromHead: 0 },
      { author: { other: 1, githubNoreply: 0, unknown: 1 } },
      { committer: { other: 0, githubNoreply: 1, unknown: 0 } },
    ].map((value, index) => ({ value, index })),
  )('rejects inconsistent history $index', ({ value }) => {
    reject({ ...after, historyIncludingHead: { ...after.historyIncludingHead, ...value } })
  })
  it('rejects every non-count in both scope and role tallies', () => {
    for (const value of [-1, '0', false, null, [], {}, 1.25, Number.MAX_SAFE_INTEGER + 1]) {
      for (const key of ['trackedFiles', 'submoduleLinks', 'sensitivePaths'])
        reject({ ...after, current: { ...after.current, [key]: value } })
      for (const role of ['author', 'committer'] as const) {
        for (const key of ['other', 'githubNoreply', 'unknown']) {
          const history = after.historyIncludingHead
          reject({
            ...after,
            historyIncludingHead: { ...history, [role]: { ...history[role], [key]: value } },
          })
        }
      }
    }
    for (const data of [
      { trackedFiles: 500001 },
      { trackedFiles: 500000, submoduleLinks: 1 },
      { author: 'other' },
      { committer: 'raw' },
      { author: 'unknown' },
    ])
      reject({ ...after, current: { ...after.current, ...data } })
  })
  it('rejects totals that could not be observed at just one tip', () => {
    reject({
      ...limited,
      historyIncludingHead: {
        ...limited.historyIncludingHead,
        distinctSensitivePaths: 1,
        sensitivePathsAbsentFromHead: 1,
      },
    })
    reject({
      ...limited,
      historyIncludingHead: {
        ...limited.historyIncludingHead,
        distinctGithubNoreplyAddresses: 2,
        githubNoreplyAddressesAbsentFromHead: 1,
      },
    })
  })
  it('rejects duplicate keys, lossy JSON numbers, malformed UTF-8, deep inputs and diagnostic leaks', () => {
    const s = JSON.stringify(after)
    for (const raw of [
      '',
      'RAW_FIXTURE:{"broken":1}',
      s + s,
      s.slice(0, -1),
      s + '\0',
      '['.repeat(12000) + ']'.repeat(12000),
      s.replace('{"schema', '{"schemaVersion":2,"schema'),
      s.replace('{"schema', '{"\\u0073chemaVersion":2,"schema'),
      s.replace('"trackedFiles":10', '"trackedFiles":11,"trackedFiles":10'),
      s.replace('"trackedFiles":10', '"trackedFiles":10.0000000000000001'),
      s.replace('"sensitivePaths":0', '"sensitivePaths":-0'),
      s.replace('"sensitivePaths":0', '"sensitivePaths":1e-10000'),
      s.replace('{"schema', '{"__proto__":{"extra":"RAW_FIXTURE"},"schema'),
      s.replace('"status":', '"status":"},\\":","status":'),
    ])
      expect(() => decodeReport(encode(raw))).toThrow(/^Invalid history report$/)
    expect(() => decodeReport(Uint8Array.from([0xff, 0xfe, ...encode(s)]))).toThrow(
      /^Invalid history report$/,
    )
  })
})
