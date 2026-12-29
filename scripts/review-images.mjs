import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const baseline = process.argv.includes('--baseline')
const out = 'test-results/review-images'
await mkdir(out, { recursive: true })
const server = await preview({ preview: { host: 'localhost', port: 4191, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  for (const mobile of [false, true]) {
    const device = mobile ? 'mobile' : 'desktop'
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
      colorScheme: mobile ? 'dark' : 'light',
      reducedMotion: 'reduce',
    })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const click = (target) => (mobile ? target.tap() : target.click())
    await page.goto('http://localhost:4191/')
    await page.getByText('Sample project', { exact: true }).waitFor()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('.brand span').textContent(), baseline ? 'v0.1.0' : 'v0.3.0')
    await page.context().setOffline(true)
    for (const name of ['.env.local', 'public/texture.bin']) {
      await click(page.getByRole('checkbox', { name: 'Include ' + name, exact: true }))
      await click(button('Include original'))
    }
    await click(button('Review ZIP'))
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    const capture = async (name) => {
      await page.mouse.move(0, 0)
      if (mobile) await page.waitForTimeout(550)
      assert.ok(!(await dialog.innerText()).includes('example_placeholder_value'))
      assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
      await page.screenshot({ path: out + '/' + device + '-' + name + '.png', animations: 'disabled' })
    }
    await capture(baseline ? 'before' : 'after')
    if (!baseline) {
      await click(dialog.getByRole('checkbox'))
      await click(button('Exclude .env.local'))
      assert.equal(await dialog.getByRole('checkbox').isChecked(), false)
      assert.equal(await button('Download original files (.zip)').isDisabled(), true)
      await capture('corrected')
    }
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
