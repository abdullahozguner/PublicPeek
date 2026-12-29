import { test, expect, type Page } from '@playwright/test'
import { copyFile, mkdir, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import after from '../docs/m2.2/after.json' with { type: 'json' }

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const open = async (page: Page) => {
  await page.goto('/')
  await button(page, 'View Git history report').click()
}
test('import and filter menus keep keyboard focus and close when tabbing out', async ({ page }) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver((list) => {
      for (const entry of list)
        for (const node of entry.addedNodes) {
          if (
            node instanceof Element &&
            (node.matches('.empty.panel') || node.querySelector('.empty.panel'))
          )
            document.documentElement.dataset.prematureReset = 'true'
        }
    })
    observer.observe(document, { subtree: true, childList: true })
  })
  await page.goto('/')
  await expect(page.getByText('Sample project', { exact: true })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('html')).not.toHaveAttribute('data-premature-reset', 'true', {
    timeout: 250,
  })
  const more = button(page, 'More import options')
  const filter = page.locator('.filter summary')
  const key = (s: string) => page.keyboard.press(s)
  await more.focus()
  await key('Enter')
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(button(page, 'Choose files')).toBeVisible()
  await key('Tab')
  await expect(button(page, 'Choose files')).toBeFocused()
  await key('Escape')
  await expect(more).toBeFocused()
  await key('Enter')
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await key('Tab')
  await key('Tab')
  await key('Tab')
  await expect(button(page, 'Review ZIP')).toBeFocused()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await filter.focus()
  await key('Enter')
  await expect(button(page, 'All files')).toBeVisible()
  await key('Tab')
  await expect(button(page, 'All files')).toBeFocused()
  await key('Escape')
  await expect(filter).toBeFocused()
  await key('Enter')
  await expect(button(page, 'All files')).toBeVisible()
  await key('Tab')
  await key('Tab')
  await key('Enter')
  await expect(filter).toBeFocused()
  await expect(page.locator('.filter-tag')).toContainText('Included')
  await key('Enter')
  await key('Shift+Tab')
  await expect(page.locator('.filter .menu')).toBeHidden()
  await button(page, 'Reset').press('Enter')
  await button(page, 'Reset project').press('Enter')
  await expect(button(page, 'Choose folder')).toBeFocused()
  await more.press('Enter')
  await expect(button(page, 'Try sample')).toHaveCount(1)
})

test('whole-second disk timestamps survive a folder import and repeated report changes', async ({
  page,
}, info) => {
  test.setTimeout(45000)
  const folder = info.outputPath('extracted')
  await mkdir(folder, { recursive: true })
  const epoch = 1600000000
  for (let n = 0; n < 20; n++) {
    const file = join(folder, 'file' + n + '.txt')
    await writeFile(file, 'Synthetic example ' + n)
    await utimes(file, epoch, epoch)
  }
  for (const name of ['after', 'limited']) {
    const path = info.outputPath('disk-' + name + '.json')
    await copyFile('docs/m2.2/' + name + '.json', path)
    await utimes(path, epoch, epoch)
  }
  await page.goto('/')
  await expect(button(page, 'View Git history report')).toBeVisible()
  await page.context().setOffline(true)
  const pick = async (label: string, path: string) => {
    const ready = page.waitForEvent('filechooser')
    await button(page, label).click()
    await (await ready).setFiles(path)
  }
  await pick('Choose folder', folder)
  await expect(page.locator('.stats')).toContainText('20 included')
  await button(page, 'View Git history report').click()
  for (let n = 0; n < 6; n++) {
    const name = n % 2 ? 'limited' : 'after'
    await pick(n ? 'Replace JSON' : 'Import JSON', info.outputPath('disk-' + name + '.json'))
    await expect(page.getByRole('dialog').getByRole('heading').nth(1)).toHaveText(
      n % 2 ? 'History check incomplete' : 'Local history check complete',
    )
  }
  await button(page, 'Close').click()
  await expect(page.locator('.stats')).toContainText('20 included')
})

test('temporary disk read errors recover within the same selection, permanent failures clear it', async ({
  page,
}) => {
  await open(page)
  const file = {
    name: 'private-name.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(after)),
  }
  const load = async (failures: number, name: string) => {
    await page.evaluate(
      ({ failures, name }) => {
        const original = FileReader.prototype.readAsArrayBuffer
        const w = window as typeof window & { reads: number; restore: () => void }
        w.reads = 0
        w.restore = () => {
          FileReader.prototype.readAsArrayBuffer = original
        }
        FileReader.prototype.readAsArrayBuffer = function (blob) {
          if (++w.reads > failures) {
            Reflect.deleteProperty(this, 'error')
            return original.call(this, blob)
          }
          Object.defineProperty(this, 'error', {
            value: new DOMException('NEVER_RENDER', name),
            configurable: true,
          })
          setTimeout(() => this.dispatchEvent(new ProgressEvent('loadend')), 0)
        }
      },
      { failures, name },
    )
    await page.locator('input[accept]').evaluate(
      (input, { name, type, bytes }) => {
        const picker = input as HTMLInputElement
        const transfer = new DataTransfer()
        transfer.items.add(new File([bytes], name, { type, lastModified: 1600000000000 }))
        picker.files = transfer.files
        picker.dispatchEvent(new Event('change', { bubbles: true }))
      },
      { name: file.name, type: file.mimeType, bytes: file.buffer.toString() },
    )
    await expect(page.getByText('Reading locally…', { exact: true })).toHaveCount(0)
    return page.evaluate(() => {
      const w = window as typeof window & { reads: number; restore: () => void }
      w.restore()
      return w.reads
    })
  }
  expect(await load(3, 'NotFoundError')).toBe(4)
  await expect(page.getByText('Imported report', { exact: true })).toBeVisible()
  expect(await load(30, 'NotFoundError')).toBe(24)
  await expect(page.getByText('No report loaded')).toBeVisible()
  expect(await load(1, 'NotAllowedError')).toBe(1)
  await expect(page.getByRole('alert')).toContainText('Could not open')
  await expect(page.getByRole('dialog')).not.toContainText(/NEVER_RENDER|private-name/)
  await expect(page.getByRole('dialog').locator('table')).toHaveCount(0)
})
