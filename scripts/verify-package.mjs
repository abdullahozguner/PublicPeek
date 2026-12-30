// Run from a clean source root after both builds. No Git, network or writes.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import { decodeReport } from '../src/historyReport.ts'

const text = (path) => readFileSync(path, 'utf8')
const json = (path) => JSON.parse(text(path))
const digest = (bytes, encoding = 'hex') => createHash('sha256').update(bytes).digest(encoding)
const pkg = json('package.json')
const lock = json('package-lock.json')
assert.equal(pkg.private, true)
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.version, '0.4.0')
assert.equal(lock.lockfileVersion, 3)
assert.equal(lock.version, pkg.version)
for (const field of ['name', 'version', 'license', 'dependencies', 'devDependencies', 'engines'])
  assert.deepEqual(lock.packages[''][field], pkg[field])
for (const [name, entry] of Object.entries(lock.packages)) {
  if (!name) continue
  assert.match(entry.resolved, /^https:\/\/registry\.npmjs\.org\//)
  assert.match(entry.integrity, /^sha512-[\w/+]+=*$/)
}
console.log('npm publishing disabled. Project metadata and pinned registry entries verified.')

const notices = text('public/THIRD-PARTY-NOTICES.txt')
assert(notices.startsWith('PublicPeek\n\n' + text('LICENSE')))
const normalize = (str) => str.trim().replace(/\s+/g, ' ')
const bundled = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@fontsource-variable/inter',
  '@fontsource-variable/jetbrains-mono',
  'vite',
  'rolldown',
]
for (const name of bundled) {
  const path = 'node_modules/' + name
  const version = json(path + '/package.json').version
  assert.equal(version, lock.packages[path].version)
  const marker =
    name +
    ' ' +
    version +
    (['rolldown', 'vite'].includes(name) ? ' (bundled browser helpers)' : '') +
    '\n\n'
  const section = notices.split(marker)[1]
  assert(section, name + ' version mismatch')
  const license =
    name === 'vite'
      ? text(path + '/LICENSE.md').split('# Licenses of bundled dependencies')[0]
      : text(path + '/LICENSE')
  assert(normalize(section).startsWith(normalize(license)), name + ' notice mismatch')
}
console.log('Matched eight notices against installed versions and license texts.')

const dist = resolve(process.env.PEEK_STATIC_DIR || 'dist')
const offline = resolve(process.env.PEEK_OFFLINE_DIR || 'offline')
const files = (root) =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .flatMap((entry) => {
      assert(!entry.isSymbolicLink())
      const name = relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/')
      if (entry.isDirectory()) {
        assert(root === dist && name === 'assets')
        return []
      }
      assert(entry.isFile())
      return [name]
    })
    .sort()

const html = text(join(dist, 'index.html'))
assert.match(html, /<html lang="en">/)
assert.equal((html.match(/<script\b/g) || []).length, 1)
const script = html.match(/<script type="module" crossorigin src="\.\/(assets\/index-[\w-]+\.js)">/)?.[1]
const style = html.match(
  /<link rel="stylesheet" crossorigin href="\.\/(assets\/index-[\w-]+\.css)">/,
)?.[1]
assert(script && style, 'Assets must use relative paths.')
assert.deepEqual(
  files(dist),
  ['index.html', script, style, 'THIRD-PARTY-NOTICES.txt', 'social-preview.png'].sort(),
)
const card = readFileSync(join(dist, 'social-preview.png'))
assert(card.equals(readFileSync('public/social-preview.png')))
assert(card.length < 1000000 && card.readUInt32BE(16) === 1280 && card.readUInt32BE(20) === 640)
assert(html.includes('rel="canonical" href="' + pkg.homepage + '"'))
assert(html.includes('property="og:image"') && html.includes(pkg.homepage + 'social-preview.png'))
assert.equal(text(join(dist, 'THIRD-PARTY-NOTICES.txt')), notices)
const standalone = text(join(offline, 'PublicPeek.html'))
const inlineScript = standalone.match(/<script type="module">([\s\S]+?)<\/script>/)?.[1]
const inlineCss = standalone.match(/<style>([\s\S]+?)<\/style>/)?.[1]
assert(inlineScript && inlineCss)
assert(standalone.includes("script-src 'sha256-" + digest(inlineScript, 'base64') + "'"))
assert(standalone.includes("style-src 'sha256-" + digest(inlineCss, 'base64') + "'"))
assert(
  standalone.includes(notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')),
)
assert(inlineScript.includes('Offline sample') && !inlineScript.includes('webkitGetAsEntry'))
assert(text(join(dist, script)).includes('webkitGetAsEntry'))
const names = ['before.json', 'after.json', 'control.json', 'limited.json']
const offlineFiles = files(offline)
// Either the build directory or the actual extracted demo with its guide.
assert.deepEqual(
  offlineFiles,
  ['PublicPeek.html', ...names, ...(process.env.PEEK_OFFLINE_DIR ? ['START-HERE.txt'] : [])].sort(),
)
for (const name of names) {
  const bytes = readFileSync(join(offline, name))
  assert(bytes.equals(readFileSync(join('docs/examples', name))))
  const report = decodeReport(bytes)
  assert.equal(report.version, pkg.version)
  assert.equal(report.status, name === 'limited.json' ? 'incomplete' : 'complete')
}
for (const doc of [html, standalone]) {
  const policy = doc
    .match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1]
    .replaceAll('&#39;', "'")
  assert(
    policy?.includes("default-src 'none'") &&
      policy.includes("connect-src 'none'") &&
      policy.includes('worker-src blob:'),
  )
  assert.match(doc, /<link rel="icon" href="data:image\/svg\+xml/)
}
for (const js of [inlineScript, text(join(dist, script))]) {
  assert(js.includes('new Worker('))
  assert.doesNotMatch(
    js,
    /sourceMappingURL=|file:\/\/\/|[a-z]:[\\]+(?:Users|Documents)|localhost|127\.0\.0\.1|node:child_process|\.sendBeacon\(|\bfetch\(|\bWebSocket\(|\.indexedDB\b|localStorage|sessionStorage/i,
  )
}
for (const css of [inlineCss, text(join(dist, style))]) {
  assert.equal(css.match(/url\(/g)?.length, 2)
  assert.doesNotMatch(css, /@import|sourceMappingURL/)
  for (const font of ['inter', 'jetbrains-mono']) {
    const bytes = readFileSync(
      'node_modules/@fontsource-variable/' + font + '/files/' + font + '-latin-wght-normal.woff2',
    )
    assert(css.includes('url(data:font/woff2;base64,' + bytes.toString('base64') + ')'))
  }
}
for (const root of [dist, offline]) {
  for (const name of files(root)) {
    const f = join(root, name)
    assert(statSync(f).size > 0)
    console.log(digest(readFileSync(f)), name)
  }
}
console.log('Static inventory, fonts, offline hashes, examples and content policies verified.')
