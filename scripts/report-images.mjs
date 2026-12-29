import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const destination = 'test-results/report-images'
await mkdir(destination, { recursive: true })
const server = await preview({ preview: { host: 'localhost', port: 4191, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] })
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      hasTouch: mobile,
      isMobile: mobile,
      colorScheme: mobile ? 'dark' : 'light',
      deviceScaleFactor: mobile ? 2 : 1,
      reducedMotion: 'reduce',
    })
    const problems = []
    page.on('console', (msg) => problems.push(msg.type()))
    page.on('pageerror', () => problems.push('pageerror'))
    page.on('websocket', () => problems.push('websocket'))
    const action = (name) => {
      const button = page.getByRole('button', { name, exact: true })
      return mobile ? button.tap() : button.click()
    }
    await page.goto('http://localhost:4191/')
    const dialog = page.getByRole('dialog', { name: 'Git history report' })
    await page.getByText('Sample project', { exact: true }).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.context().setOffline(true)
    page.on('request', (r) => {
      if (!/^(blob|data):/.test(r.url())) problems.push('request')
    })
    const shot = async (name) => {
      await page.mouse.move(0, 0)
      if (mobile) await page.waitForTimeout(550)
      const text = await dialog.innerText()
      assert.doesNotMatch(text, /example_placeholder|example\.invalid|\.env|@|[a-f\d]{40}|[a-z]:\\/i)
      assert(
        await dialog.evaluate((d) =>
          [d, ...d.querySelectorAll('.report-scroll, table, th, td')].every(
            (el) => el.scrollWidth <= el.clientWidth,
          ),
        ),
      )
      await page.screenshot({ path: destination + '/' + name + '.png', animations: 'disabled' })
      assert.deepEqual(problems, [])
    }
    await action('View Git history report')
    await dialog.getByText('Synthetic examples').waitFor()
    await shot(mobile ? 'mobile-example' : 'desktop')
    if (!mobile) {
      await action('Control')
      await shot('desktop-control')
      await action('Limited scan')
      await dialog.getByText('History check incomplete').waitFor()
      await shot('desktop-limited')
    }
    const wait = page.waitForEvent('filechooser')
    await action('Import JSON')
    await (await wait).setFiles(mobile ? 'docs/examples/limited.json' : 'docs/examples/after.json')
    await dialog.getByText('Imported report', { exact: true }).waitFor()
    await dialog
      .getByText(mobile ? 'History check incomplete' : 'Local history check complete', { exact: true })
      .waitFor()
    await shot(mobile ? 'mobile' : 'desktop-import')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
