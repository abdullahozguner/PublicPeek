import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { crc32 } from 'node:zlib'
import { unzipSync } from 'fflate'
import { fixture } from '../src/sample'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tick = (page: Page, path: string) =>
  page.getByRole('checkbox', { name: 'Include ' + path, exact: true })
const modal = (page: Page) => page.getByRole('dialog')
const data = {
  '.dotfile': Buffer.from('Dotted file\r\n'),
  'src/hello.ts': Buffer.from('export const total = 17\r\n'),
  'src/test.json': Buffer.from([239, 187, 191, 123, 125, 13, 10]),
  'src/empty.txt': Buffer.alloc(0),
  'docs/çalışma-東京.md': Buffer.from('Plan ☀\r\n'),
  'docs/plan.txt': Buffer.from('Email: synthetic-person@example.invalid\r\nC:\\Users\\TestUser\\work'),
  'bin/example.bin': Buffer.from([1, 0, 255, 2, 50, 3, 0]),
  'large.txt': Buffer.alloc(512 * 1024 + 1, 65),
  '.env.test': Buffer.from('APP_TOKEN=example_private_placeholder'),
  '.git/config': Buffer.from('SYNTHETIC_GIT_SENTINEL'),
  'other/hello.ts': Buffer.from('OMITTED_CONTENT'),
  'example.html': Buffer.from(
    '<img src="https://example.invalid/test"><script>console.error("executed")</script>',
  ),
}
async function writeFolder(info: TestInfo) {
  const root = info.outputPath('fictional-project')
  for (const [path, value] of Object.entries(data)) {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, value)
  }
  return root
}
async function choose(page: Page, root: string) {
  const promise = page.waitForEvent('filechooser')
  await button(page, 'Choose folder').click()
  const chooser = await promise
  expect(chooser.isMultiple()).toBeTruthy()
  await chooser.setFiles(root)
  await expect(page.getByRole('heading', { name: 'fictional-project' })).toBeVisible()
  await expect(page.locator('.sample-tip')).toHaveCount(0)
}
async function start(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /orbit-web/ })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}
async function verifyZip(page: Page, expected: Record<string, Buffer>, info: TestInfo) {
  await button(page, 'Review ZIP').click()
  await expect(modal(page)).toBeVisible()
  return downloadAndCompare(page, expected, info)
}
async function downloadAndCompare(page: Page, expected: Record<string, Buffer>, info: TestInfo) {
  const submit = button(page, 'Download original files (.zip)')
  await expect(submit).toBeDisabled()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  const event = page.waitForEvent('download')
  await submit.click()
  const download = await event
  expect(download.suggestedFilename()).toBe('publicpeek-reviewed.zip')
  const target = info.outputPath('download.zip')
  await download.saveAs(target)
  const bytes = await readFile(target)
  const actual = unzipSync(bytes)
  expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort())
  for (const [path, value] of Object.entries(expected)) {
    expect(Buffer.from(actual[path]).equals(value), path).toBe(true)
  }
  // Independent walk of local headers, data lengths, CRCs and end record.
  let i = 0
  const seen: string[] = []
  while (bytes.readUInt32LE(i) === 0x04034b50) {
    const name = bytes.subarray(i + 30, i + 30 + bytes.readUInt16LE(i + 26)).toString()
    seen.push(name)
    expect(bytes.readUInt32LE(i + 14)).toBe(crc32(expected[name]))
    expect(bytes.readUInt32LE(i + 18)).toBe(expected[name].length)
    expect(bytes.readUInt16LE(i + 28)).toBe(0)
    i += 30 + Buffer.byteLength(name) + expected[name].length
  }
  expect(seen.sort()).toEqual(Object.keys(expected).sort())
  expect(bytes.readUInt32LE(i)).toBe(0x02014b50)
  expect(bytes.readUInt32LE(bytes.length - 22)).toBe(0x06054b50)
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(seen.length)
  expect(bytes.readUInt32LE(bytes.length - 6)).toBe(i)
  return bytes
}
async function verifyOfflineAssets(page: Page) {
  const logo = page.locator('.brand img')
  await expect(logo).toBeVisible()
  await expect(logo).toHaveAttribute('src', /^data:image\/svg\+xml/)
  expect(
    await logo.evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      return img.naturalWidth
    }),
  ).toBe(128)
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', /^data:image\/svg\+xml/)
  // Both typefaces must be usable offline, including the monospaced review paths.
  const faces = await page.evaluate(async () => {
    const loaded = await Promise.all(
      ['Inter', 'Jet'].map((family) => document.fonts.load('500 13px ' + family)),
    )
    return loaded.map((entries) => entries.some((entry) => entry.status === 'loaded'))
  })
  expect(faces).toEqual([true, true])
}
async function verifyStorage(page: Page) {
  const storage = await page.evaluate(async () => ({
    session: sessionStorage.length,
    local: localStorage.length,
    caches: await caches.keys(),
    databases: await indexedDB.databases(),
    registrations: (await navigator.serviceWorker.getRegistrations()).length,
  }))
  expect(storage).toEqual({ session: 0, local: 0, caches: [], databases: [], registrations: 0 })
  expect(await page.context().cookies()).toEqual([])
  return storage
}
async function reset(page: Page) {
  await button(page, 'Reset').click()
  await button(page, 'Reset project').click()
  await expect(page.getByRole('heading', { name: 'Review a project' })).toBeVisible()
  await expect(page.locator('.file-list')).toHaveCount(0)
  expect(
    await page
      .locator('input[type=file]')
      .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).files?.length)),
  ).toEqual([0, 0])
}

test('demo selection, masked text, simulation, ZIP review and complete reset', async ({
  page,
}, info) => {
  await start(page)
  await expect(page.locator('.stats')).toContainText('10 included')
  await expect(page.locator('.stats')).toContainText('5 findings (0 in ZIP)')
  const source = page.getByRole('link', { name: /View source on GitHub/ })
  await expect(source).toHaveAttribute('href', 'https://github.com/abdullahozguner/PublicPeek')
  await expect(source).toHaveAttribute('rel', 'noopener noreferrer')
  await button(page, 'Local only').click()
  await expect(modal(page).getByRole('link')).toHaveAttribute(
    'href',
    'https://github.com/abdullahozguner/PublicPeek',
  )
  await page.keyboard.press('Escape')
  await button(page, 'Dismiss sample tip').click()
  await expect(page.locator('.sample-tip')).toHaveCount(0)
  await expect(tick(page, '.env.local')).not.toBeChecked()
  await tick(page, '.env.local').click()
  await expect(modal(page)).toContainText('original file')
  await button(page, 'Cancel').click()
  await expect(tick(page, '.env.local')).not.toBeChecked()
  await button(page, 'Review & include').click()
  await button(page, 'Include original').click()
  await expect(page.locator('.stats')).toContainText('5 findings (2 in ZIP)')
  await button(page, 'File preview').click()
  await expect(page.locator('pre')).toContainText('[masked]')
  await expect(page.locator('body')).not.toContainText('example_placeholder_value')
  await tick(page, 'src/App.tsx').uncheck()
  await expect(page.locator('.delta')).toContainText('After 10 files')
  await button(page, /^AI text/).click()
  await button(page, 'Preview text').click()
  await expect(modal(page)).toContainText('--- .env.local ---')
  await expect(modal(page)).not.toContainText('example_placeholder_value')
  await expect(modal(page)).not.toContainText('--- src/App.tsx ---')
  await page.keyboard.press('Escape')
  await button(page, /^GitHub/).click()
  await button(page, 'View simulation').click()
  await expect(modal(page)).toContainText('Simulation only')
  await expect(modal(page)).toContainText('src/App.tsx')
  await button(page, 'Close').click()
  await button(page, /^ZIP archive/).click()
  await button(page, 'View manifest').click()
  await expect(modal(page)).not.toContainText('src/App.tsx')
  await modal(page).getByRole('button', { name: 'Review ZIP' }).click()
  await expect(modal(page)).toContainText('Download original files (.zip)')
  await button(page, 'Back').click()
  const expected = Object.fromEntries(
    fixture
      .filter(([name]) => !['notes.md', 'src/App.tsx', 'public/texture.bin'].includes(name))
      .map(([name, v]) => [name, typeof v === 'string' ? Buffer.from(v) : Buffer.from(v)]),
  )
  const zip = await verifyZip(page, expected, info)
  expect(zip.includes('example_placeholder_value')).toBe(true)
  expect(zip.includes('aria@example.invalid')).toBe(false)
  await reset(page)
  await button(page, 'Try sample').click()
  await expect(tick(page, '.env.local')).not.toBeChecked()
  await expect(tick(page, 'src/App.tsx')).toBeChecked()
})

test('real directory chooser offline, requests, storage, original bytes and inert content', async ({
  page,
  context,
}, info) => {
  const requests: string[] = [],
    messages: string[] = [],
    sockets: string[] = []
  page.on('console', (msg) => messages.push(msg.text()))
  page.on('pageerror', (error) => messages.push(error.message))
  const blobs: string[] = [],
    browserUI = new Set<string>()
  context.on('request', (req) => {
    const url = req.url()
    if (url.startsWith('blob:http://localhost:4189/')) blobs.push(req.resourceType())
    // Edge opens a separate, browser-owned downloads panel on save.
    else if (req.method() === 'GET' && /^edge:\/\/(downloads-hub|resources|fileicon)\//.test(url))
      browserUI.add(new URL(url).hostname)
    else requests.push(req.method() + ' ' + url)
  })
  page.on('websocket', (ws) => sockets.push(ws.url()))
  await page.goto('/', { waitUntil: 'load' })
  const startup = requests.slice()
  await context.setOffline(true)
  await verifyOfflineAssets(page)
  await expect(page.locator('.sample')).toBeVisible()
  expect(startup).toHaveLength(3)
  expect(startup).toEqual(
    expect.arrayContaining([
      'GET http://localhost:4189/',
      expect.stringMatching(/\/assets\/[\w.-]+\.js$/),
      expect.stringMatching(/\/assets\/[\w.-]+\.css$/),
    ]),
  )
  expect(
    requests.every((req) =>
      /^GET http:\/\/localhost:4189\/(?:$|assets\/[\w.-]+\.(?:css|js)$)/.test(req),
    ),
    requests.join('\n'),
  ).toBe(true)
  // Blob worker requests are only surfaced by some engines.
  if (context.browser()?.browserType().name() === 'chromium') expect(blobs.length).toBeGreaterThan(0)
  await choose(page, await writeFolder(info))
  await expect(page.getByText('Git history not scanned')).toBeVisible()
  await expect(button(page, /^GitHub/)).toContainText('Unknown')
  await button(page, /^GitHub/).click()
  await button(page, 'Learn why').click()
  await expect(modal(page)).toContainText('cannot tell')
  await button(page, 'Close').click()
  await expect(tick(page, '.git/config')).toBeDisabled()
  for (const path of ['docs/plan.txt', '.env.test', 'large.txt', 'bin/example.bin'])
    await expect(tick(page, path)).not.toBeChecked()
  await button(page, /^example.html/).click()
  await expect(page.locator('pre')).toContainText('<script>')
  await expect(page.locator('.contents img')).toHaveCount(0)
  await button(page, /^plan.txt/).click()
  await button(page, 'File preview').click()
  await expect(page.locator('body')).not.toContainText('TestUser')
  await expect(page.locator('body')).not.toContainText('synthetic-person')
  await tick(page, 'bin/example.bin').click()
  await button(page, 'Include original').click()
  await tick(page, 'other/hello.ts').uncheck()
  await expect(button(page, /^ZIP archive/)).toContainText('7 files')
  await expect(button(page, /^AI text/)).toContainText('6 files')
  await button(page, /^AI text/).click()
  await button(page, 'Preview text').click()
  await expect(modal(page)).not.toContainText('bin/example.bin')
  await expect(modal(page)).not.toContainText('OMITTED_CONTENT')
  await expect(modal(page)).toContainText('çalışma-東京')
  await button(page, 'Close').click()
  const blocked = ['.git/config', 'other/hello.ts', 'large.txt', 'docs/plan.txt', '.env.test']
  const zip = await verifyZip(
    page,
    Object.fromEntries(Object.entries(data).filter(([path]) => !blocked.includes(path))),
    info,
  )
  for (const path of blocked) expect(zip.includes(data[path as keyof typeof data])).toBe(false)
  await reset(page)
  await expect(page.locator('body')).not.toContainText('fictional-project')
  await button(page, 'Try sample').click()
  await expect(page.getByText('Sample project')).toBeVisible()
  const storage = await verifyStorage(page)
  expect(messages).toEqual([])
  expect(sockets).toEqual([])
  expect(requests).toEqual(startup)
  const evidence = {
    browser: process.env.PEEK_CHANNEL || 'chrome',
    version: context.browser()?.version(),
    startup,
    postLoad: requests.slice(startup.length),
    storage,
    cookies: await context.cookies(),
    messages,
    sockets,
    localBlobTypes: blobs,
    internalEdgeUI: [...browserUI].sort(),
  }
  await writeFile(info.outputPath('observations.json'), JSON.stringify(evidence, null, 2) + '\n')
})

test('file fallback, duplicate names, blank selection and retry', async ({ page }) => {
  await start(page)
  const file = { name: 'same.txt', mimeType: 'text/plain', buffer: Buffer.from('fiction') }
  await button(page, 'More import options').click()
  const promise = page.waitForEvent('filechooser')
  await button(page, 'Choose files').click()
  await (await promise).setFiles([file, file])
  await expect(page.getByRole('alert')).toContainText('Duplicate')
  await button(page, 'Dismiss error').click()
  await page.getByLabel('File picker').setInputFiles([file])
  await expect(page.getByText(/Relative paths unavailable/)).toBeVisible()
  await button(page, 'Exclude file').click()
  await expect(button(page, 'Review ZIP')).toBeDisabled()
  await button(page, 'View manifest').click()
  await expect(modal(page)).toContainText('Select at least one file')
  await button(page, 'Close').click()
  await button(page, 'Include file').click()
  await expect(button(page, 'Review ZIP')).toBeEnabled()
  await button(page, 'More import options').click()
  await button(page, 'Try sample').click()
  await expect(page.getByText('Sample project')).toBeVisible()
})

test('native directory drag and drop, with nested entries', async ({ page, context }, info) => {
  await start(page)
  const root = await writeFolder(info)
  const cdp = await context.newCDPSession(page)
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await cdp.send('Input.dispatchDragEvent', {
      type,
      x: 220,
      y: 280,
      data: { items: [], files: [root], dragOperationsMask: 1 },
    })
  }
  await expect(page.getByRole('heading', { name: 'fictional-project' })).toBeVisible()
  await expect(tick(page, 'src/hello.ts')).toBeChecked()
  await expect(tick(page, '.env.test')).not.toBeChecked()
  await expect(tick(page, '.git/config')).toBeDisabled()
})

test('keyboard search, collapse, filters and local processing details', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  const search = page.getByRole('textbox', { name: 'Search files' })
  await expect(search).toBeFocused()
  await search.fill('src/main')
  await expect(tick(page, 'src/main.tsx')).toBeVisible()
  await expect(tick(page, 'src/App.tsx')).toHaveCount(0)
  await search.fill('absent')
  await button(page, 'Clear filters').click()
  await search.fill('utils')
  await button(page, 'Clear search').click()
  await button(page, 'src').click()
  await expect(tick(page, 'src/main.tsx')).toHaveCount(0)
  // WebKit leaves focus on the page after a pointer click. Send Enter to the folder itself.
  await button(page, 'src').press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(button(page, 'App.tsx')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.contents')).toContainText('formatTime')
  await page.getByLabel('Filter files').click()
  await button(page, 'With findings').click()
  await expect(page.locator('.leaf')).toHaveCount(2)
  await button(page, /With findings ·/).click()
  await button(page, 'Local only').click()
  await expect(modal(page)).toContainText('512 KiB')
  await page.keyboard.press('Escape')
  await button(page, 'Reset').click()
  await button(page, 'Cancel').click()
  await expect(page.getByText('Sample project')).toBeVisible()
})

test('responsive layouts, theme switch and phone controls', async ({ page }) => {
  await start(page)
  for (const width of [1440, 1280, 1024, 940, 810, 768, 540, 390, 360, 320]) {
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, /^notes.md/).click()
  await expect(page.locator('.contents')).toContainText('Local path')
  await button(page, 'Back to files').click()
  await tick(page, 'src/utils.ts').uncheck()
  await expect(button(page, /^ZIP archive/)).toContainText('9 files')
  await button(page, 'Switch to dark theme').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, 'Review ZIP').click()
  await expect(modal(page)).toBeInViewport()
  await button(page, 'Back').click()
  await button(page, 'Switch to light theme').click()
  await reset(page)
})

test('selection defaults, long text navigation, large file review and disabled Git entries', async ({
  page,
}, info) => {
  await start(page)
  const root = await writeFolder(info)
  await writeFile(join(root, 'long.txt'), 'A'.repeat(32768) + 'last page')
  await choose(page, root)
  await button(page, 'long.txt').click()
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await button(page, 'Next').click()
  await expect(page.locator('pre')).toHaveText('last page')
  await button(page, 'Previous').click()
  await page.getByLabel('Filter files').click()
  await button(page, 'Exclude all files').click()
  await expect(button(page, 'Review ZIP')).toBeDisabled()
  await page.getByLabel('Filter files').click()
  await button(page, 'Restore defaults').click()
  await expect(tick(page, '.env.test')).not.toBeChecked()
  await expect(tick(page, 'large.txt')).not.toBeChecked()
  await expect(tick(page, 'long.txt')).toBeChecked()
  await button(page, /^config/).click()
  await expect(page.locator('.inspector')).toContainText('Always excluded')
  await expect(button(page, 'Include file')).toHaveCount(0)
  await page.getByLabel('Filter files').click()
  await button(page, 'Exclude all files').click()
  await tick(page, 'large.txt').click()
  await expect(modal(page)).toContainText('Larger than 512 KiB')
  await button(page, 'Include original').click()
  await expect(button(page, /^AI text/)).toContainText('0 files')
  await expect(page.locator('.destinations')).toContainText('Skipped')
  await verifyZip(page, { 'large.txt': data['large.txt'] }, info)
})

test('too-large project fails closed and selected files are cleared', async ({ page }) => {
  await start(page)
  await page.getByLabel('File picker').evaluate((input) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(32 * 1024 * 1024 + 1)], 'too-large.bin'))
    ;(input as HTMLInputElement).files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.getByRole('alert')).toContainText('32 MiB')
  await expect(button(page, 'Review ZIP')).toHaveCount(0)
  await expect(page.getByLabel('File picker')).toHaveValue('')
  await button(page, 'Try sample').click()
  await expect(tick(page, 'README.md')).toBeChecked()
})

test('reads a dropped directory across multiple batches', async ({ page, context }, info) => {
  const root = info.outputPath('many')
  await mkdir(root, { recursive: true })
  await Promise.all(Array.from({ length: 112 }, (_, i) => writeFile(join(root, i + '.txt'), 'example')))
  await start(page)
  const cdp = await context.newCDPSession(page)
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await cdp.send('Input.dispatchDragEvent', {
      type,
      x: 280,
      y: 310,
      data: { items: [], files: [root], dragOperationsMask: 1 },
    })
  }
  await expect(page.locator('.leaf')).toHaveCount(112)
  await expect(page.locator('.stats')).toContainText('112 included')
})

test('phone touch controls and actual download with offline networking', async ({
  browser,
  baseURL,
}, info) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 2,
    hasTouch: true,
    colorScheme: 'dark',
  })
  try {
    const page = await context.newPage()
    await page.goto('/', { waitUntil: 'load' })
    await context.setOffline(true)
    await verifyOfflineAssets(page)
    await button(page, /^Inspect/).tap()
    await expect(page.locator('.inspector')).toBeVisible()
    await button(page, 'Review & include').tap()
    await button(page, 'Include original').tap()
    await expect(page.locator('.destinations')).toContainText('Masked')
    await button(page, 'Back to files').tap()
    await tick(page, 'public/texture.bin').tap()
    await button(page, 'Include original').tap()
    await expect(page.locator('.compare .sharing-note')).toContainText(
      'ZIP keeps original names and contents.',
    )
    await button(page, 'Review ZIP').tap()
    const approval = modal(page).getByRole('checkbox')
    await approval.tap()
    await expect(button(page, originalDownload)).toBeEnabled()
    await button(page, 'Exclude .env.local').tap()
    await expect(approval).not.toBeChecked()
    await expect(button(page, originalDownload)).toBeDisabled()
    await expect(modal(page)).toContainText('1 file in this ZIP needs attention')
    await button(page, 'Exclude public/texture.bin').tap()
    await expect(modal(page)).toContainText('Checks can miss sensitive data')
    await button(page, 'Back').tap()
    await expect(page.locator('.stats')).toContainText('10 included')
    await expect(page.locator('.stats')).toContainText('1 unscanned (0 in ZIP)')
    const expected = Object.fromEntries(
      fixture
        .filter(([name]) => !['notes.md', '.env.local', 'public/texture.bin'].includes(name))
        .map(([name, v]) => [name, typeof v === 'string' ? Buffer.from(v) : Buffer.from(v)]),
    )
    await verifyZip(page, expected, info)
  } finally {
    await context.close()
  }
})

test('the 1,500 file boundary supports narrowing and switching projects', async ({ page }) => {
  await start(page)
  await page.getByLabel('File picker').evaluate((input) => {
    const data = new DataTransfer()
    for (let i = 0; i < 1500; i++) data.items.add(new File(['fixture ' + i], i + '.ts'))
    ;(input as HTMLInputElement).files = data.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.locator('.stats')).toContainText('1500 included', { timeout: 15000 })
  await page.getByRole('textbox').fill('1499.ts')
  await expect(page.locator('.leaf')).toHaveCount(1)
  await tick(page, '1499.ts').uncheck()
  await expect(page.locator('.stats')).toContainText('1499 included')
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page, 'Review ZIP').click()
  await expect(modal(page).locator('.zip-row')).toHaveCount(1499)
  await expect(button(page, 'Included 1499')).toBeInViewport()
  await expect(modal(page).locator('.zip-size')).toBeInViewport({ ratio: 1 })
  await button(page, 'Exclude 0.ts').click()
  await expect(button(page, 'Included 1498')).toBeVisible()
  await expect(button(page, 'Excluded 2')).toBeVisible()
  await button(page, 'Back').click()
  await expect(page.getByRole('textbox')).toHaveValue('1499.ts')
  await expect(page.locator('.leaf')).toHaveCount(1)
  await button(page, 'More import options').click()
  await button(page, 'Try sample').click()
  await expect(page.locator('.stats')).toContainText('10 included')
  await expect(page.getByRole('textbox')).toHaveValue('')
})

test('closing dialogs preserves focus and cancelling a scan clears the work', async ({ page }) => {
  await start(page)
  const local = button(page, 'Local only')
  await local.focus()
  await page.keyboard.press('Enter')
  await expect(modal(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(local).toBeFocused()
  await page.getByLabel('File picker').evaluate((input) => {
    const data = new DataTransfer()
    for (let i = 0; i < 64; i++) data.items.add(new File(['text '.repeat(100000)], i + '.txt'))
    ;(input as HTMLInputElement).files = data.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await button(page, 'Cancel').click()
  await expect(page.getByText('Review a project')).toBeVisible()
  await button(page, 'Try sample').click()
  await expect(page.locator('.stats')).toContainText('10 included')
  await expect(page.getByText('Selected files')).toHaveCount(0)
})

const originalDownload = 'Download original files (.zip)'
const flaggedSample = async (page: Page) => {
  for (const name of ['.env.local', 'public/texture.bin']) {
    await tick(page, name).click()
    await button(page, 'Include original').click()
  }
}
const expectedSample = (omit: string[]) =>
  Object.fromEntries(
    fixture
      .filter(([name]) => !omit.includes(name))
      .map(([name, contents]) => [
        name,
        typeof contents === 'string' ? Buffer.from(contents, 'utf8') : Buffer.from(contents),
      ]),
  )

test('corrected flagged review downloads only remaining originals offline', async ({
  page,
  context,
}, info) => {
  await start(page)
  await page.waitForLoadState('networkidle')
  const network: string[] = [],
    consoleEvents: string[] = []
  context.on('request', (req) => {
    if (!/^(blob:|edge:\/\/(downloads-hub|resources|fileicon)\/)/.test(req.url()))
      network.push(req.method())
  })
  page.on('websocket', () => network.push('websocket'))
  page.on('console', (msg) => consoleEvents.push(msg.type()))
  page.on('pageerror', () => consoleEvents.push('pageerror'))
  await context.setOffline(true)
  await expect(page.locator('.compare .sharing-note')).toBeVisible()
  await flaggedSample(page)
  await button(page, /^AI text/).click()
  await button(page, 'Preview text').click()
  await expect(modal(page)).toContainText('--- .env.local ---')
  await expect(modal(page)).not.toContainText('example_placeholder_value')
  await button(page, 'Close').click()
  await button(page, 'Review ZIP').click()
  const review = modal(page)
  await expect(review).toContainText('AI text masks matches. ZIP keeps original names and contents.')
  await expect(review).toContainText('2 files in this ZIP need attention')
  await expect(review).toContainText('1 with findings')
  await expect(review).toContainText('1 unscanned')
  await expect(review).toContainText('11 AI text files')
  await expect(review.locator('.zip-row')).toHaveCount(12)
  await expect(review.locator('.zip-row').first()).toContainText('2 findings')
  await expect(review.locator('.zip-row').nth(1)).toContainText('Unscanned')
  await expect(review).not.toContainText('example_placeholder_value')
  await expect(button(page, 'Excluded 1')).toBeVisible()
  const confirm = review.getByRole('checkbox')
  const submit = button(page, originalDownload)
  await confirm.check()
  await expect(submit).toBeEnabled()
  await button(page, 'Exclude .env.local').press('Enter')
  await expect(button(page, 'Exclude public/texture.bin')).toBeFocused()
  await expect(confirm).not.toBeChecked()
  await expect(submit).toBeDisabled()
  await expect(review).toContainText('Confirmation cleared')
  await expect(review).toContainText('1 file in this ZIP needs attention')
  await expect(review).toContainText('0 with findings')
  await expect(review).toContainText('10 AI text files')
  await expect(button(page, 'Included 11')).toBeVisible()
  await expect(button(page, 'Excluded 2')).toBeVisible()
  await expect(review.locator('.zip-list')).not.toContainText('.env.local')
  await expect(page.locator('.stats')).toContainText('11 included')
  await expect(page.locator('.stats')).toContainText('1 unscanned (1 in ZIP)')
  await expect(page.locator('.option1')).toContainText('10 files')
  await expect(page.locator('.option2')).toContainText('12 files')
  await verifyStorage(page)
  const zip = await downloadAndCompare(page, expectedSample(['notes.md', '.env.local']), info)
  await verifyStorage(page)
  expect(zip.includes('example_placeholder_value')).toBe(false)
  expect(zip.includes('aria@example.invalid')).toBe(false)
  await expect(tick(page, '.env.local')).not.toBeChecked()
  await expect(tick(page, 'public/texture.bin')).toBeChecked()
  await button(page, 'Preview text').click()
  await expect(modal(page)).not.toContainText('--- .env.local ---')
  await expect(modal(page)).not.toContainText('--- public/texture.bin ---')
  await button(page, 'Close').click()
  await reset(page)
  await button(page, 'Try sample').click()
  await expect(tick(page, 'public/texture.bin')).not.toBeChecked()
  await expect(tick(page, '.env.local')).not.toBeChecked()
  await verifyStorage(page)
  expect(network).toEqual([])
  expect(consoleEvents).toEqual([])
})

test('reinclusion requires fresh approval and retains original configuration bytes', async ({
  page,
}, info) => {
  await start(page)
  await flaggedSample(page)
  await button(page, 'View manifest').click()
  await button(page, 'Exclude public/texture.bin').click()
  await expect(modal(page)).toContainText('0 unscanned')
  await expect(page.locator('.stats')).toContainText('1 unscanned (0 in ZIP)')
  await button(page, 'Excluded 2').click()
  await button(page, 'Include public/texture.bin').press('Enter')
  await expect(page.getByRole('dialog', { name: 'Review file' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Include public/texture.bin')).toBeFocused()
  await button(page, 'Review included files').click()
  await modal(page).getByRole('button', { name: 'Review ZIP' }).click()
  const approval = modal(page).getByRole('checkbox')
  await approval.check()
  await button(page, 'Exclude .env.local').click()
  await expect(approval).not.toBeChecked()
  await approval.check()
  await button(page, 'Excluded 3').click()
  await button(page, 'Include .env.local').click()
  await expect(page.getByRole('dialog', { name: 'Review file' })).toContainText('Possible credential')
  await expect(page.locator('body')).not.toContainText('example_placeholder_value')
  await button(page, 'Cancel').click()
  await expect(button(page, 'Included 10')).toBeVisible()
  await button(page, 'Include .env.local').click()
  await button(page, 'Include original').click()
  await button(page, 'Review included files').click()
  await expect(approval).not.toBeChecked()
  await expect(button(page, originalDownload)).toBeDisabled()
  const zip = await downloadAndCompare(page, expectedSample(['notes.md', 'public/texture.bin']), info)
  expect(zip.includes('example_placeholder_value')).toBe(true)
})

test('last exclusion blocks empty ZIP, preserves focus and supports recovery', async ({ page }) => {
  await start(page)
  await page
    .getByLabel('File picker')
    .setInputFiles({ name: 'only.txt', mimeType: 'text/plain', buffer: Buffer.from('fiction') })
  await expect(tick(page, 'only.txt')).toBeChecked()
  await button(page, 'Review ZIP').press('Enter')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Exclude only.txt').press('Space')
  await expect(button(page, 'Included 0')).toBeFocused()
  await expect(button(page, originalDownload)).toBeDisabled()
  await expect(modal(page)).toContainText('Your ZIP is empty')
  await expect(modal(page).getByRole('checkbox')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Review ZIP')).toBeDisabled()
  await expect(button(page, 'View manifest')).toBeFocused()
  await button(page, 'View manifest').press('Enter')
  await button(page, 'View excluded files').press('Enter')
  await expect(button(page, 'Excluded 1')).toBeFocused()
  await button(page, 'Include only.txt').press('Enter')
  await button(page, 'Review included files').click()
  await modal(page).getByRole('button', { name: 'Review ZIP' }).click()
  await expect(modal(page).getByRole('checkbox')).not.toBeChecked()
  await expect(button(page, originalDownload)).toBeDisabled()
})

test('overlapping hints and hidden names stay masked in both ZIP lists', async ({ page }) => {
  await start(page)
  const privateName = 'synthetic@example.invalid.bin'
  await page.getByLabel('File picker').setInputFiles([
    { name: privateName, mimeType: 'application/octet-stream', buffer: Buffer.from([0, 255]) },
    { name: 'normal.txt', mimeType: 'text/plain', buffer: Buffer.from('illustration') },
    { name: '.git', mimeType: 'text/plain', buffer: Buffer.from('must stay locked') },
  ])
  await expect(page.locator('.leaf')).toHaveCount(3)
  await button(page, 'Review ZIP').click()
  await button(page, 'Excluded 2').click()
  await expect(modal(page)).toContainText('Git metadata · Locked')
  await expect(button(page, 'Include .git')).toHaveCount(0)
  await button(page, /^Include \[masked name\]/).click()
  await button(page, 'Include original').click()
  await button(page, 'Included 2').click()
  await expect(modal(page)).toContainText('1 file in this ZIP needs attention')
  await expect(modal(page)).toContainText('1 with findings')
  await expect(modal(page)).toContainText('1 unscanned')
  await expect(modal(page)).toContainText('1 in both groups')
  await expect(modal(page)).toContainText('Masked names will appear in full')
  expect(await page.locator('body').innerHTML()).not.toContain(privateName)
  await button(page, /^Exclude \[masked name\]/).click()
  await expect(modal(page)).not.toContainText('Masked names will appear in full')
  await expect(modal(page)).toContainText('Checks can miss sensitive data')
  await button(page, 'Back').click()
  await expect(button(page, /^GitHub/)).toContainText('Unknown')
})

test('masked twins keep distinct actions, original names and bytes on a narrow screen', async ({
  page,
  context,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  await page.waitForLoadState('networkidle')
  await context.setOffline(true)
  const first = 'first@example.invalid.bin'
  const second = 'second@example.invalid.bin'
  const payload = Buffer.from([0, 15, 255, 13, 10])
  await page.getByLabel('File picker').setInputFiles([
    { name: first, mimeType: 'application/octet-stream', buffer: Buffer.from([0, 126, 250]) },
    { name: second, mimeType: 'application/octet-stream', buffer: payload },
  ])
  await expect(page.locator('.leaf')).toHaveCount(2)
  await expect(button(page, 'Review ZIP')).toBeDisabled()
  await button(page, 'View manifest').click()
  await button(page, 'View excluded files').click()
  for (const id of [1, 2]) {
    await button(page, 'Include [masked name] (file ' + id + ')').click()
    const prompt = page.getByRole('dialog', { name: 'Review file' })
    await expect(prompt.locator('.inclusion .notice')).toBeInViewport({ ratio: 1 })
    await expect(prompt.locator('.inclusion .notice')).toContainText(
      'ZIP keeps the original file name and contents.',
    )
    await expect(button(page, 'Include original')).toBeInViewport()
    expect(await page.locator('body').innerHTML()).not.toContain('@example.invalid')
    await button(page, 'Include original').click()
  }
  await button(page, 'Review included files').click()
  await modal(page).getByRole('button', { name: 'Review ZIP' }).click()
  await expect(modal(page)).toContainText('2 files in this ZIP need attention')
  await expect(modal(page)).toContainText('2 in both groups')
  await expect(modal(page)).toContainText('0 AI text files')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Exclude [masked name] (file 1)').click()
  await expect(button(page, 'Exclude [masked name] (file 2)')).toBeFocused()
  await expect(button(page, originalDownload)).toBeDisabled()
  expect(await page.locator('body').innerHTML()).not.toContain('@example.invalid')
  await verifyStorage(page)
  const zip = await downloadAndCompare(page, { [second]: payload }, info)
  expect(zip.includes(first)).toBe(false)
  await expect(button(page, /^AI text/)).toContainText('0 files')
  await button(page, /^AI text/).click()
  await button(page, 'Preview text').click()
  await expect(modal(page)).toContainText('No text files selected.')
  await expect(modal(page)).toContainText('1 selected file skipped.')
  await button(page, 'Close').click()
  await reset(page)
  await verifyStorage(page)
})

test('flagged review stays operable at narrow widths and low heights', async ({ page }) => {
  await start(page)
  await flaggedSample(page)
  await button(page, 'Review ZIP').click()
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [768, 560],
    [568, 320],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    const result = await modal(page).evaluate((dialog) => {
      const rect = dialog.getBoundingClientRect()
      return {
        fits: rect.width <= innerWidth && rect.height <= innerHeight,
        overflow: Array.from(
          dialog.querySelectorAll('.dialog-body,.zip-tabs,.zip-row,.zip-list,.actions,.btn'),
        )
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      }
    })
    expect(result, String(width)).toEqual({ fits: true, overflow: [] })
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page, 'Exclude .env.local').click()
  await expect(button(page, 'Exclude public/texture.bin')).toBeInViewport()
  await expect(button(page, originalDownload)).toBeInViewport()
  await expect(button(page, originalDownload)).toBeDisabled()
})

test('automated accessibility scan of sample and review', async ({ page }) => {
  await start(page)
  await flaggedSample(page)
  for (const stage of ['light', 'flagged', 'dark', 'mobile', 'mobile-inspector', 'review', 'excluded']) {
    if (stage === 'flagged') await button(page, 'Review ZIP').click()
    if (stage === 'dark') await button(page, 'Back').click()
    if (stage === 'excluded') await button(page, 'Excluded 1').click()
    if (stage === 'dark') await button(page, 'Switch to dark theme').click()
    if (stage === 'mobile') await page.setViewportSize({ width: 390, height: 844 })
    if (stage === 'mobile-inspector') await button(page, /^Inspect/).click()
    if (stage === 'review') await button(page, 'Review ZIP').click()
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect
      .soft(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
        })),
        stage,
      )
      .toEqual([])
  }
})
