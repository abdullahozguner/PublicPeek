// Same Vite entry and report viewer. Only the synthetic project is enabled.
// Fail closed if the build stops being a single script plus a single stylesheet.
import { build } from 'vite'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { decodeReport } from '../src/historyReport.ts'

const result = await build({ mode: 'offline', build: { write: false } })
const { output } = result
assert.equal(output.length, 3)
const index = output.find((asset) => asset.fileName === 'index.html')
const js = output.find((asset) => asset.type === 'chunk' && asset.isEntry)
const css = output.find((asset) => asset.fileName.endsWith('.css'))
assert(index && js && css)
assert.deepEqual(js.imports, [])
assert.deepEqual(js.dynamicImports, [])
const script = js.code
const style = css.source
assert.doesNotMatch(script, /<\/script|<!--|sourceMappingURL|import\.meta/i)
assert.doesNotMatch(style, /<\/style|@import|sourceMappingURL|url\((?!data:font\/woff2)/i)
assert.equal((style.match(/url\(data:font\/woff2/g) || []).length, 2)
assert(script.includes('Offline sample') && script.includes('new Worker('))
assert(!script.includes('webkitGetAsEntry') && !script.includes('Folder picker'))

const hash = (s) => createHash('sha256').update(s).digest('base64')
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "script-src 'sha256-" + hash(script) + "'",
  "style-src 'sha256-" + hash(style) + "'",
  'img-src data:',
  'font-src data:',
  'worker-src blob:',
  "connect-src 'none'",
].join('; ')
const security = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'
const notices = (await readFile('public/THIRD-PARTY-NOTICES.txt', 'utf8'))
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
const html = index.source
  // Keep web-only sharing metadata and canonical URLs out of the disk trial.
  .replace(/\s*<(?:link\s+rel="canonical"|meta\s+(?:property="og:|name="twitter:))[^>]*>/g, '')
  .replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/, () => security)
  .replace(/<title>.*<\/title>/, '<title>PublicPeek · Offline preview</title>')
  .replace(/<noscript>.*<\/noscript>/, '')
  .replace(
    '<div id="root"></div>',
    () =>
      '<noscript>Extract this file and open it in a browser that runs local HTML and JavaScript. A document preview cannot run PublicPeek.</noscript><div id="root"></div><template id="third-party-notices">' +
      notices +
      '</template>',
  )
  .replace(
    '<link rel="stylesheet" crossorigin href="./' + css.fileName + '">',
    () => '<style>' + style + '</style>',
  )
  .replace(
    '<script type="module" crossorigin src="./' + js.fileName + '"></script>',
    () => '<script type="module">' + script + '</script>',
  )
assert(
  html.includes(security) &&
    html.includes('<script type="module">' + script + '</script>') &&
    html.includes('<style>' + style + '</style>') &&
    html.includes(notices),
)
assert.doesNotMatch(
  html,
  /file:\/\/\/|[a-z]:[\\]+(?:Users|Documents)|localhost|127\.0\.0\.1|\/assets\/index-|sourceMappingURL=|github\.io\/PublicPeek|social-preview\.png/i,
)

const samples = new Map()
for (const name of ['before', 'after', 'control', 'limited']) {
  const bytes = await readFile('docs/examples/' + name + '.json')
  const report = decodeReport(bytes)
  assert.equal(report.version, '0.4.0')
  assert.equal(report.status, name === 'limited' ? 'incomplete' : 'complete')
  samples.set(name, bytes)
}
await mkdir('offline', { recursive: true })
await writeFile('offline/PublicPeek.html', html, 'utf8')
for (const [name, bytes] of samples) await writeFile('offline/' + name + '.json', bytes)
console.log(
  'Built offline/PublicPeek.html with bundled fonts, worker, notices and a hash-based content policy. Copied four redacted examples alongside it.',
)
