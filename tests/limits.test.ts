import { expect, it } from 'vitest'
import { pages } from '../src/model'
import { inspect } from '../src/scan'
import { fromDrop } from '../src/imports'

it('paginates long UTF-8 text without losing pairs, whitespace or line endings', () => {
  const input = 'hello😀\r\nこんにちは\n'.repeat(25000)
  const result = pages(input)
  expect(result.length).toBeGreaterThan(1)
  expect(result.join('')).toBe(input)
  expect(result.every((part) => part.length <= 32768 && !/[\uD800-\uDFFF]/u.test(part))).toBe(true)
  expect(pages('a🙂b', 2)).toEqual(['a', '🙂', 'b'])
})
it('excludes common binary extensions even when headers look textual', () => {
  for (const ext of ['zip', 'bin', 'pdf', 'docx', 'db', 'jpg', 'exe', 'wasm']) {
    expect(inspect('f.' + ext, new TextEncoder().encode('synthetic')).status).toBe('binary')
  }
})
it('reports only a conventional field label, without its value', () => {
  const file = inspect('.env', new TextEncoder().encode('ORBIT_API_KEY=synthetic_dummy_value'))
  expect(file.findings[1].label).toBe('ORBIT_API_KEY')
  expect(JSON.stringify(file.findings)).not.toContain('synthetic_dummy_value')
})
function dragMock() {
  const first = {
    isFile: true,
    name: 'one.txt',
    file: (done: (file: File) => void) => done(new File(['one'], 'one.txt')),
  }
  const second = {
    isFile: true,
    name: 'two.txt',
    file: (done: (file: File) => void) => done(new File(['two'], 'two.txt')),
  }
  const batches = [[first], [second], []]
  const dir = {
    name: 'fiction',
    isDirectory: true,
    createReader: () => ({ readEntries: (next: (values: unknown[]) => void) => next(batches.shift()!) }),
  }
  return { items: [{ kind: 'file', webkitGetAsEntry: () => dir }] } as unknown as DataTransfer
}
it('reads repeated directory batches until empty and handles cancellation', async () => {
  const controller = new AbortController()
  const folder = await fromDrop(dragMock(), controller.signal)
  expect(folder.files.map((f) => f.path)).toEqual(['one.txt', 'two.txt'])
  controller.abort()
  await expect(fromDrop(dragMock(), controller.signal)).rejects.toThrow()
})
it('does not accept a partial drop when handles are missing', async () => {
  const drop = {
    items: [{ kind: 'file' }, { kind: 'file' }],
    files: [new File([], 'only.txt')],
  } as unknown as DataTransfer
  await expect(fromDrop(drop, new AbortController().signal)).rejects.toThrow(/Incomplete/)
})
