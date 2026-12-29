import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'
import { unzipSync } from 'fflate'
import { preview } from 'vite'
import { demoFiles } from './history-fixtures.ts'

const destination = 'test-results/history-images'
await mkdir(destination, { recursive: true })
const folder = join(await mkdtemp(join(destination, 'snapshot-')), 'orbit-kit')
for (const [name, value] of Object.entries(demoFiles)) {
  const file = join(folder, name)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, value)
}

const server = await preview({ preview: { host: 'localhost', port: 4191, strictPort: true } })
let browser
try {
  // Software rasterization keeps small edge pixels consistent across local captures.
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] })
  for (const mobile of [false, true]) {
    const label = mobile ? 'mobile' : 'desktop'
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
      colorScheme: mobile ? 'dark' : 'light',
      reducedMotion: 'reduce',
    })
    const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
    const click = (el) => (mobile ? el.tap() : el.click())
    await page.goto('http://localhost:4191/')
    await page.context().setOffline(true)
    const events = []
    for (const kind of ['console', 'pageerror', 'websocket']) page.on(kind, () => events.push(kind))
    page.on('request', (request) => {
      if (!request.url().startsWith('blob:')) events.push('request')
    })
    await page.getByText('Sample project', { exact: true }).waitFor()
    const select = page.waitForEvent('filechooser')
    await click(button('Choose folder'))
    await (await select).setFiles(folder)
    await page.getByRole('heading', { name: 'orbit-kit' }).waitFor()
    await click(page.getByTitle('src/clock.ts', { exact: true }))
    await click(button(/^GitHub/))
    await click(button(/^Findings/))
    await page.mouse.move(0, 0)
    await page.evaluate(() => {
      window.scrollTo(0, 0)
      return document.fonts.ready
    })
    await page.waitForTimeout(550)
    const text = await page.locator('body').innerText()
    for (const expected of ['10 included', 'Git history not scanned', 'Unknown', 'No matches found'])
      assert.ok(text.includes(expected))
    assert.doesNotMatch(text, /@|\.env|Sentinel|example_placeholder_value/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.screenshot({
      path: join(destination, label + '.png'),
      animations: 'disabled',
      fullPage: mobile,
    })
    await click(button('Review ZIP'))
    await click(page.getByRole('dialog').getByRole('checkbox'))
    const downloading = page.waitForEvent('download')
    await click(button('Download original files (.zip)'))
    const saved = join(destination, label + '.zip')
    await (await downloading).saveAs(saved)
    const entries = unzipSync(await readFile(saved))
    assert.deepEqual(Object.keys(entries).sort(), Object.keys(demoFiles).sort())
    for (const [name, value] of Object.entries(demoFiles))
      assert.deepEqual(Buffer.from(entries[name]), Buffer.from(value))
    assert.deepEqual(events, [])
    console.log(
      label,
      'offline browser review and export verified',
      Object.keys(entries).length,
      'paths',
    )
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
