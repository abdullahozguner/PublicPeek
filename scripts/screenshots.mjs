import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
const destination = 'test-results/screenshots'
await mkdir(destination, { recursive: true })
const server = await preview({ preview: { host: 'localhost', port: 4191, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 936 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  const capture = async (page, name, fullPage = false) => {
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    await page.getByText('Sample project', { exact: true }).waitFor()
    await page.screenshot({ path: destination + '/' + name + '.png', fullPage, animations: 'disabled' })
  }
  await page.goto('http://localhost:4191/')
  await capture(page, 'desktop')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await capture(page, 'desktop-dark')
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await page.getByRole('button', { name: 'Review ZIP', exact: true }).click()
  await capture(page, 'review')
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await phone.goto('http://localhost:4191/')
  await capture(phone, 'mobile')
  await phone.getByRole('button', { name: 'Switch to dark theme' }).tap()
  await phone.getByRole('button', { name: /^Inspect/ }).tap()
  await phone.evaluate(() => window.scrollTo(0, 0))
  // Let the browser's transient tap highlight fade before capturing the settled state.
  await phone.waitForTimeout(600)
  await capture(phone, 'mobile-inspection', true)
} finally {
  await browser?.close()
  await server.close()
}
