import { describe, it, expect } from 'vitest'
import { maskPaste, sampleLog } from '../src/paste'
function review(text: string) {
  const result = maskPaste(text)
  if ('error' in result) throw new Error(result.error)
  return result
}
describe('paste review', () => {
  it('keeps debugging context and counts matching lines only once', () => {
    const r = review(sampleLog)
    expect(r.hidden).toBe(3)
    expect(r.output).toContain('HTTP 401')
    expect(r.output).not.toMatch(/fictional|example.invalid|\/home\//)
    expect(r.categories).toEqual(['Credential', 'Email', 'Local path'])
  })
  it.each([
    'Authorization: Bearer fictional',
    'SESSION_TOKEN=fictional',
    'api-key: fictional',
    'ghp_fictional123456',
    '--password fictional',
    'Cookie: sid=fictional',
    'user@fictional.invalid',
    'C:\\Users\\fictional\\App',
    '/home/fictional/index.ts',
    'https://name:fictional@example.invalid',
    'X-Auth-Token: fictional',
    'npm_1234567890fictional1234567890',
    '\x1b[31mPASS\x1b[0mWORD=fictional',
    '  "client_secret": "fictional"',
  ])('removes a complete matching line %s', (line) => {
    expect(review('first\r\n' + line + '\nlast').output).toBe('first\n[masked]\nlast')
  })
  it('keeps non-sensitive whitespace and line breaks', () => {
    expect(review('  build\r\n\tfailed\u2028\n').output).toBe('  build\n\tfailed\n\n')
  })
  it('hides private notes and key material across lines', () => {
    for (const raw of [
      'Private notes\nfictional',
      '-----BEGIN OPENSSH PRIVATE KEY-----\nfictional',
      '-----BEGIN RSA PRIVATE KEY-----\nfictional\n-----END RSA PRIVATE KEY-----',
    ]) {
      expect(review(raw).output).not.toContain('fictional')
    }
  })
  it('protects multiline assignments and continuation lines', () => {
    for (const raw of [
      'TOKEN=\nfictional',
      'SESSION_TOKEN=\nfictional',
      'DATABASE_URL=\nfictional',
      'MY_API_KEY:\n  fictional',
      '"private_key": "first\nfictional"',
      'Authorization: Bearer\n  fictional',
      'PASSWORD="first\nfictional"',
      'secret: |\n  fictional',
      'api_key=first\\\nfictional',
    ]) {
      expect(review(raw).output).not.toContain('fictional')
    }
  })
  it('handles several categories on a single line', () => {
    const x = review('token=fictional user@fictional.invalid /home/fictional')
    expect(x.hidden).toBe(1)
    expect(x.categories).toHaveLength(3)
  })
  it('keeps unmatched output unchanged, including literal markup', () => {
    expect(review('<img src=x>\n[masked]\n').hidden).toBe(0)
    expect(review('HTTP 401\n').output).toBe('HTTP 401\n')
  })
  it.each([
    '',
    '  ',
    'a\0b',
    'a\u202eb',
    'a\u200bb',
    'a\ud800',
    'a'.repeat(4097),
    'x\n'.repeat(2000),
    'token=a\n'.repeat(101),
    '🙂'
      .repeat(4096)
      .split(/(.{2000})/u)
      .join('\n')
      .repeat(5),
  ])('rejects incomplete or ambiguous input %# without echoing it', (raw) => {
    const r = maskPaste(raw)
    expect(r).toHaveProperty('error')
    expect(r).not.toHaveProperty('output')
  })
  it('accepts the byte, line, length and findings boundaries', () => {
    expect(review(('x'.repeat(4095) + '\n').repeat(16)).hidden).toBe(0)
    expect(review('x\n'.repeat(1999)).hidden).toBe(0)
    expect(review('a'.repeat(4096)).hidden).toBe(0)
    expect(review('token=a\n'.repeat(100)).hidden).toBe(100)
  })
})
