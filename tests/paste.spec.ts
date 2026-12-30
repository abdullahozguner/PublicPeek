import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const area = (p: Page) => p.getByRole('dialog').getByRole('textbox')
const confirm = (p: Page) => p.getByRole('checkbox', { name: 'I reviewed the text above' })
async function observe(page: Page, deny = false) {
  const writes: string[] = []
  const reads: string[] = []
  await page.exposeFunction('recordCopy', (s: string) => writes.push(s))
  await page.exposeFunction('recordRead', () => reads.push('unexpected'))
  await page.addInitScript((denied) => {
    const win = window as unknown as {
      recordCopy: (s: string) => Promise<void>
      recordRead: () => Promise<void>
    }
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        readText: win.recordRead,
        read: win.recordRead,
        writeText: async (s: string) => {
          if (denied) throw new Error('fictional-error-must-not-appear')
          await win.recordCopy(s)
        },
      },
    })
  }, deny)
  return { writes, reads }
}
test('paste never reads the clipboard, copies only reviewed text and preserves project selection', async ({
  page,
}) => {
  const { writes, reads } = await observe(page)
  await page.goto('/')
  const trigger = button(page, 'Paste & Mask')
  await expect(trigger).toBeVisible()
  await page.getByRole('checkbox', { name: 'Include src/App.tsx' }).uncheck()
  const before = await page.locator('.stats').textContent()
  const events: string[] = []
  page.on('request', (r) => events.push(r.url()))
  page.on('websocket', () => events.push('socket'))
  page.on('console', (m) => events.push(m.type()))
  page.on('pageerror', () => events.push('error'))
  await page.context().setOffline(true)
  await trigger.click()
  await expect(area(page)).toHaveValue('')
  await expect(button(page, 'Review text')).toBeDisabled()
  const value =
    '<img src="https://example.invalid/log">\nTOKEN=demo_only\nhello@host.invalid\n/home/fake/test.ts\nError 401'
  await area(page).fill(value)
  await button(page, 'Review text').click()
  const safe = '<img src="https://example.invalid/log">\n[masked]\n[masked]\n[masked]\nError 401'
  await expect(area(page)).toHaveValue(safe)
  await expect(page.getByRole('dialog')).toContainText('3 lines masked')
  await expect(page.getByRole('dialog').locator('img')).toHaveCount(0)
  await expect(button(page, 'Copy preview')).toBeDisabled()
  await confirm(page).check()
  expect(writes).toEqual([])
  await button(page, 'Copy preview').click()
  await expect(page.getByText(/Preview copied/)).toBeVisible()
  expect(writes).toEqual([safe])
  await button(page, 'Edit input').click()
  await expect(area(page)).toHaveValue(value)
  await area(page).fill('hello')
  await button(page, 'Review text').click()
  await expect(confirm(page)).not.toBeChecked()
  await expect(button(page, 'Copy preview')).toBeDisabled()
  await expect(page.getByText('No matches found')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(page.locator('.stats')).toHaveText(before!)
  await trigger.click()
  await expect(area(page)).toHaveValue('')
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect([...events, ...reads]).toEqual([])
  expect(writes).toEqual([safe])
})
test('sample on a direct link, denied clipboard and clearing leave no original in the preview', async ({
  page,
}) => {
  await observe(page, true)
  await page.goto('/#paste')
  await button(page, 'Try example').click()
  await button(page, 'Review text').click()
  await expect(area(page)).toHaveValue(/HTTP 401/)
  await expect(area(page)).not.toHaveValue(/fictional|example.invalid/)
  await confirm(page).check()
  await button(page, 'Copy preview').click()
  await expect(page.getByText(/Clipboard unavailable/)).toBeVisible()
  await expect(page.getByRole('dialog')).not.toContainText('fictional-error')
  expect(
    await area(page).evaluate(
      (e: HTMLTextAreaElement) => e.selectionStart === 0 && e.selectionEnd === e.value.length,
    ),
  ).toBe(true)
  await button(page, 'Clear').click()
  await expect(area(page)).toHaveValue('')
  await expect(button(page, 'Copy preview')).toHaveCount(0)
  await area(page).fill('x'.repeat(4097))
  await button(page, 'Review text').click()
  await expect(page.getByRole('alert')).toContainText('4,096')
  await expect(button(page, 'Copy preview')).toHaveCount(0)
  await button(page, 'Close').click()
  await button(page, 'Reset').click()
  await button(page, 'Reset project').click()
  await button(page, 'Paste & Mask').click()
  await expect(area(page)).toHaveValue('')
})
for (const mode of ['light', 'dark'] as const)
  test('paste accessibility and responsive layout in ' + mode, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode })
    await page.goto('/')
    await button(page, 'Paste & Mask').click()
    for (const reviewed of [false, true]) {
      if (reviewed) {
        await button(page, 'Try example').click()
        await button(page, 'Review text').click()
      }
      for (const [width, height] of [
        [1440, 920],
        [820, 625],
        [390, 844],
        [320, 568],
        [568, 320],
      ]) {
        await page.setViewportSize({ width, height })
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        )
        expect(
          await page
            .locator('.paste-dialog,.paste-body,.paste-actions')
            .evaluateAll((els) => els.every((e) => e.scrollWidth <= e.clientWidth + 1)),
        ).toBe(true)
      }
      await page.setViewportSize({ width: 390, height: 844 })
      const result = await new AxeBuilder({ page })
        .include('.paste-dialog')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    }
  })
test('paste works in the offline HTML with no folder picker or web requests', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('offline/PublicPeek.html')).href + '#paste')
  await button(page, 'Try example').click()
  await button(page, 'Review text').click()
  await expect(page.getByText('3 lines masked')).toBeVisible()
  await expect(button(page, 'Choose folder')).toHaveCount(0)
  expect(requests).toEqual([])
})
