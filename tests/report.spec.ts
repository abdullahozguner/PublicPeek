import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { crc32 } from 'node:zlib'
import { unzipSync } from 'fflate'
import { fixture, demoFiles, fictional } from '../scripts/history-fixtures.ts'
import { fixture as sample } from '../src/sample'
import { messages } from '../history/schema'
import demo from '../docs/m2.1/demo.json' with { type: 'json' }
import limited from '../docs/m2.1/limited.json' with { type: 'json' }

const label = 'View Git history report'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Git history report' })
const picker = (page: Page) => page.locator('input[accept]')
const cells = (page: Page) => dialog(page).locator('table:not(.roles) tbody td')
const value = (data: unknown) => Buffer.from(JSON.stringify(data))
const initial = ['0', '1', '1', '0', '1', '1', '1', '0', '1']
const control = ['0', '0', '0', '0', '0', '0', '1', '0', '1']
const before = ['1', '0', '1', '1', '0', '1', '0', '0', '0']
const open = async (page: Page) => {
  await button(page, label).click()
  await expect(dialog(page)).toBeVisible()
}
const launch = async (page: Page) => {
  await page.goto('/')
  await expect(button(page, label)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}
async function upload(page: Page, buffer: Buffer, name = 'DO_NOT_ECHO.json') {
  const wait = page.waitForEvent('filechooser')
  await dialog(page)
    .getByRole('button', { name: /^(Import|Replace) JSON$/ })
    .click()
  const chooser = await wait
  expect(chooser.isMultiple()).toBe(false)
  await chooser.setFiles({ name, buffer, mimeType: 'application/json' })
  await expect(picker(page)).toHaveValue('')
}

function observe(page: Page, fileUrl?: string) {
  const events: string[] = []
  let navigations = 0
  const browserUI = new Set<string>()
  page.context().on('request', (request) => {
    if (
      request.method() === 'GET' &&
      /^edge:\/\/(downloads-hub|resources|fileicon)\//.test(request.url())
    )
      browserUI.add(new URL(request.url()).hostname)
    else if (request.url() === fileUrl && request.method() === 'GET' && request.isNavigationRequest())
      navigations++
    else if (!/^(blob:|data:)/.test(request.url())) events.push('request:' + request.method())
  })
  page.on('console', (m) => events.push('console:' + m.type()))
  page.on('pageerror', () => events.push('pageerror'))
  page.on('websocket', () => events.push('websocket'))
  return async (info: TestInfo) => {
    const storage = await page.evaluate(async () => {
      async function get(fn: () => number | Promise<number>) {
        try {
          return await fn()
        } catch (e) {
          return e instanceof DOMException && e.name === 'SecurityError' ? 'blocked' : 'unavailable'
        }
      }
      return {
        local: await get(() => localStorage.length),
        session: await get(() => sessionStorage.length),
        databases: await get(async () => (await indexedDB.databases()).length),
        caches: await get(async () => (await caches.keys()).length),
        registrations: await get(async () => (await navigator.serviceWorker.getRegistrations()).length),
      }
    })
    for (const result of Object.values(storage))
      expect(fileUrl ? [0, 'blocked', 'unavailable'] : [0]).toContain(result)
    const cookies = (await page.context().cookies()).length
    expect(cookies).toBe(0)
    // Firefox does not surface local file navigation as a request. Match
    // the exact document when visible. Never allow an arbitrary GET.
    if (fileUrl) expect(page.url()).toBe(fileUrl)
    expect(navigations).toBeLessThanOrEqual(1)
    expect(events).toEqual([])
    await writeFile(
      info.outputPath(fileUrl ? 'standalone-check.json' : 'report-check.json'),
      JSON.stringify({ events, storage, cookies, navigations, browserUI: [...browserUI] }, null, 2),
    )
  }
}

async function checkLimited(page: Page) {
  await expect(dialog(page).getByRole('heading').nth(1)).toHaveText('History check incomplete')
  const alert = dialog(page).getByRole('alert')
  await expect(alert).toContainText('1-commit limit')
  await expect(alert).toContainText('Older commits were not examined')
  await expect(alert).toBeInViewport()
  await expect(cells(page)).toHaveText(control)
  await expect(dialog(page)).not.toContainText('check complete')
  expect(
    await dialog(page).evaluate(
      (d) =>
        !!(
          d.querySelector('[role="alert"]')!.compareDocumentPosition(d.querySelector('table')!) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
    ),
  ).toBe(true)
}

test('new CLI JSON reproduces the archived trees, earlier-only findings, control and incomplete limit', async ({
  page,
}, info) => {
  test.setTimeout(60000)
  const file = (args: string[], status = 0) => {
    const command = spawnSync(process.execPath, ['history/cli.ts', '--json', ...args], {
      timeout: 25000,
      windowsHide: true,
    })
    expect(command.status).toBe(status)
    expect(command.stderr.length).toBe(0)
    expect(command.stdout.toString()).not.toMatch(/@|Orbit|DO_NOT_ECHO|\.env|[a-f0-9]{40}/)
    return command.stdout
  }
  const a = fixture()
  const b = fixture()
  try {
    const empty = file([a.dir])
    const error = file([], 1)
    for (const repo of [a, b]) {
      for (const [p, s] of Object.entries(demoFiles)) repo.put(p, s)
      repo.put('README.md', 'First edition')
    }
    a.put('.env.orbit', 'DUMMY=fictional')
    a.commit(fictional)
    const first = file([a.dir])
    a.git('rm', '--quiet', '--', '.env.orbit')
    b.commit()
    for (const repo of [a, b]) {
      repo.put('README.md', demoFiles['README.md'])
      repo.commit()
    }
    expect(a.git('rev-parse', 'HEAD^{tree}')).toBe(b.git('rev-parse', 'HEAD^{tree}'))
    const cases = [
      [first, demo.before, before, 'before'],
      [file([a.dir]), demo.after, initial, 'after'],
      [file([b.dir]), demo.control, control, 'control'],
      [file(['--max-commits', '1', a.dir], 2), limited, control, 'limited'],
    ] as const
    await launch(page)
    const verify = observe(page)
    await page.context().setOffline(true)
    await open(page)
    await expect(dialog(page)).toContainText('Synthetic examples')
    await expect(cells(page)).toHaveText(initial)
    await expect(dialog(page)).toContainText('One address used by both author and committer counts once')
    await expect(dialog(page)).toContainText('10 tracked files at HEAD')
    await button(page, 'Control').click()
    await expect(cells(page)).toHaveText(control)
    await expect(dialog(page)).toContainText('10 tracked files at HEAD')
    await button(page, 'Limited scan').click()
    await checkLimited(page)
    for (const [bytes, expected, table, name] of cases) {
      expect(JSON.parse(bytes.toString())).toEqual({ ...expected, version: '0.4.0' })
      expect(bytes.equals(await readFile(resolve('docs/examples', name + '.json')))).toBe(true)
      await writeFile(info.outputPath(name + '.json'), bytes)
      await upload(page, bytes)
      await expect(dialog(page)).toContainText('Imported report')
      await expect(dialog(page)).toContainText('Source and date unverified')
      await expect(dialog(page)).toContainText('GitHub visibility is unknown')
      await expect(cells(page)).toHaveText([...table])
      if (expected.status === 'incomplete') await checkLimited(page)
      await dialog(page).getByText('Commit roles and coverage').click()
      await expect(dialog(page)).toContainText('CLI v0.4.0 · Schema 1')
      await expect(dialog(page).locator('.roles td')).toHaveText(
        [expected.historyIncludingHead.author, expected.historyIncludingHead.committer].flatMap((x) =>
          [x.githubNoreply, x.other, x.unknown].map(String),
        ),
      )
      await expect(dialog(page)).not.toContainText('DO_NOT_ECHO')
    }
    for (const [bytes, title] of [
      [empty, 'No commits at HEAD'],
      [error, 'History check unavailable'],
    ] as const) {
      await upload(page, bytes)
      await expect(dialog(page).getByRole('heading', { name: title })).toBeVisible()
      await expect(cells(page)).toHaveCount(0)
    }
    await verify(info)
  } finally {
    a.cleanup()
    b.cleanup()
  }
})

test('the stable viewer preserves older reports and rejects unknown versions without stale counts', async ({
  page,
}) => {
  await launch(page)
  await page.context().setOffline(true)
  await open(page)
  for (const version of ['0.2.1', '0.2.2', '0.3.0-rc.1', '0.3.0', '0.4.0']) {
    await upload(page, value({ ...demo.after, version }))
    await expect(cells(page)).toHaveText(initial)
    await dialog(page).getByText('Commit roles and coverage').click()
    await expect(
      dialog(page).getByText('CLI v' + version + ' · Schema 1', { exact: true }),
    ).toBeVisible()
  }
  await upload(page, value({ ...demo.after, version: '0.3.1' }))
  await expect(dialog(page).getByRole('alert')).toContainText('Could not open')
  await expect(cells(page)).toHaveCount(0)
  await expect(dialog(page)).not.toContainText('0.3.1')
})

test('invalid or oversized replacements clear results and never echo content, names or diagnostics', async ({
  page,
}, info) => {
  await launch(page)
  const verify = observe(page)
  await page.context().setOffline(true)
  await open(page)
  const raw = '<img src="https://fixture.invalid/DO_NOT_ECHO" onerror="console.log(123)">'
  const wrong = { ...limited, issues: [{ code: 'commitLimit', message: raw }] }
  for (const bytes of [
    Buffer.from(raw),
    Buffer.alloc(0),
    Buffer.from('{"head":'),
    value(wrong),
    value(demo),
    value([limited]),
    value({ ...limited, version: '0.3.0-rc.2' }),
    value({ ...limited, version: '0.4.1' }),
    value({ ...limited, schemaVersion: 2 }),
    value({ ...limited, issues: [{ code: 'unexpected', message: raw }] }),
    value({ ...limited, commitsExamined: 0 }),
    value({ ...limited, issues: [] }),
    value({ ...limited, head: raw }),
    Buffer.from(
      JSON.stringify(limited).replace('{"schemaVersion":1', '{"schemaVersion":2,"schemaVersion":1'),
    ),
    Buffer.alloc(65537, 65),
  ]) {
    await upload(page, value(demo.after))
    await expect(cells(page)).toHaveText(initial)
    await upload(page, bytes)
    await expect(dialog(page).getByRole('alert')).toContainText(
      bytes.length > 65536 ? 'exceeds 64 KiB' : 'Could not open',
    )
    await expect(dialog(page)).toContainText('No report loaded')
    await expect(cells(page)).toHaveCount(0)
    await expect(dialog(page)).not.toContainText('Imported report')
    expect(await dialog(page).innerHTML()).not.toMatch(/DO_NOT_ECHO|fixture\.invalid/)
  }
  await page.keyboard.press('Escape')
  await open(page)
  await expect(cells(page)).toHaveCount(0)
  await button(page, 'View examples').click()
  await expect(cells(page)).toHaveText(initial)
  await verify(info)
})

test('aborts pending reads on replacement, cancellation, dialog close and timeout', async ({ page }) => {
  await launch(page)
  await open(page)
  await upload(page, value(demo.after))
  await expect(cells(page)).toHaveText(initial)
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsArrayBuffer
    FileReader.prototype.readAsArrayBuffer = function (blob: Blob) {
      if (blob.size !== 7000) return read.call(this, blob)
      const stale = this.onloadend
      setTimeout(() => {
        // A late notification from a superseded reader can never replace a new result.
        stale?.call(this, new ProgressEvent('loadend') as ProgressEvent<FileReader>)
      }, 300)
    }
  })
  async function pending() {
    await upload(page, Buffer.alloc(7000, 32))
    await expect(dialog(page)).toContainText('Reading locally')
    await expect(cells(page)).toHaveCount(0)
  }
  await pending()
  await upload(page, value(demo.before))
  await page.waitForTimeout(400)
  await expect(cells(page)).toHaveText(before)
  await pending()
  await button(page, 'Cancel').click()
  await expect(cells(page)).toHaveText(initial)
  await pending()
  await page.keyboard.press('Escape')
  await open(page)
  await page.waitForTimeout(400)
  await expect(cells(page)).toHaveText(initial)
  await page.clock.install()
  await pending()
  await page.clock.fastForward(11000)
  await expect(dialog(page)).toContainText('Could not open')
  await expect(cells(page)).toHaveCount(0)
})

test('keyboard, picker cancel, reset with or without a project and dark theme', async ({ page }) => {
  await launch(page)
  await button(page, 'Switch to dark theme').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, label).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await button(page, 'After deletion').focus()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Control')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(cells(page)).toHaveText(control)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await checkLimited(page)
  await dialog(page).getByText('How to import a report').focus()
  await page.keyboard.press('Space')
  await expect(dialog(page).locator('code')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(button(page, label)).toBeFocused()
  await open(page)
  const wait = page.waitForEvent('filechooser')
  await button(page, 'Import JSON').press('Enter')
  await (await wait).setFiles(resolve('docs/m2.1/limited.json'))
  await expect(dialog(page)).toContainText('Imported report')
  await checkLimited(page)
  await picker(page).setInputFiles([])
  await checkLimited(page)
  await button(page, 'Reset report').press('Enter')
  await expect(cells(page)).toHaveText(initial)
  await upload(page, value(demo.before))
  await page.keyboard.press('Escape')
  await button(page, 'Reset').click()
  await button(page, 'Reset project').click()
  await open(page)
  await expect(cells(page)).toHaveText(initial)
  await upload(page, value(limited))
  await checkLimited(page)
  await button(page, 'Close').click()
  await open(page)
  await checkLimited(page)
  await button(page, 'Close').click()
  await button(page, 'Reset').click()
  await button(page, 'Reset project').click()
  await open(page)
  await expect(cells(page)).toHaveText(initial)
  await button(page, 'Close').click()
  await button(page, 'Try sample').click()
  await expect(page.getByText('Git history not scanned', { exact: true })).toBeVisible()
})

async function download(page: Page, expected: Record<string, Buffer>, output: string) {
  await button(page, 'Review ZIP').click()
  const save = button(page, 'Download original files (.zip)')
  await expect(save).toBeDisabled()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  const wait = page.waitForEvent('download')
  await save.click()
  await (await wait).saveAs(output)
  const bytes = await readFile(output)
  const files = unzipSync(bytes)
  expect(Object.keys(files).sort()).toEqual(Object.keys(expected).sort())
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(Object.keys(expected).length)
  for (const [name, original] of Object.entries(expected)) {
    expect(Buffer.from(files[name]).equals(original), name).toBe(true)
    expect(crc32(files[name])).toBe(crc32(original))
  }
  return bytes
}

test('report isolation keeps a real folder selection, AI text, GitHub unknown and exact ZIP bytes', async ({
  page,
}, info) => {
  const root = info.outputPath('orbit-kit')
  for (const [name, text] of Object.entries(demoFiles)) {
    const file = join(root, name)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
  }
  await launch(page)
  await open(page)
  await upload(page, value(limited))
  await checkLimited(page)
  await button(page, 'Close').click()
  const verify = observe(page)
  await page.context().setOffline(true)
  const wait = page.waitForEvent('filechooser')
  await button(page, 'Choose folder').click()
  await (await wait).setFiles(root)
  await expect(page.getByRole('heading', { name: 'orbit-kit' })).toBeVisible()
  await open(page)
  await expect(cells(page)).toHaveText(initial)
  await button(page, 'Close').click()
  const omitted = 'tests/clock.test.ts'
  await page.getByRole('checkbox', { name: 'Include ' + omitted, exact: true }).uncheck()
  const expected = Object.fromEntries(
    Object.entries(demoFiles)
      .filter(([name]) => name !== omitted)
      .map(([name, text]) => [name, Buffer.from(text)]),
  )
  const ai = async () => {
    await page.getByRole('button', { name: /^AI text/ }).click()
    await button(page, 'Preview text').click()
    const preview = await page.getByRole('dialog').innerText()
    await button(page, 'Close').click()
    return preview
  }
  const text = await ai()
  const first = await download(page, expected, info.outputPath('report-before.zip'))
  const state = await page.locator('.file-list').innerText()
  await open(page)
  await upload(page, value(demo.before))
  await expect(cells(page)).toHaveText(before)
  await page.locator('.report-story').evaluate((el) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['NO_IMPORT'], 'DO_NOT_ECHO.json'))
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
  })
  await expect(cells(page)).toHaveText(before)
  await upload(page, value(limited))
  await checkLimited(page)
  await button(page, 'Close').click()
  await expect(page.locator('.file-list')).toHaveText(state, { useInnerText: true })
  await expect(page.getByRole('checkbox', { name: 'Include ' + omitted, exact: true })).not.toBeChecked()
  await expect(page.locator('.stats')).toContainText('9 included')
  await expect(page.getByText('Separate report in memory')).toBeVisible()
  const git = page.getByRole('button', { name: /^GitHub/ })
  await git.click()
  await expect(git).toContainText('Unknown')
  await expect(page.getByText('Git history not scanned')).toBeVisible()
  expect(await ai()).toBe(text)
  const second = await download(page, expected, info.outputPath('report-after.zip'))
  expect(second.equals(first)).toBe(true)
  await open(page)
  await checkLimited(page)
  await verify(info)
})

async function fits(page: Page) {
  expect(
    await dialog(page).evaluate((d) => {
      const rect = d.getBoundingClientRect()
      return (
        rect.left >= -1 &&
        rect.right <= innerWidth + 1 &&
        rect.top >= -1 &&
        rect.bottom <= innerHeight + 1 &&
        [
          d,
          ...d.querySelectorAll(
            '.report-scroll,.dialog-head,.report-source,.report-options,.report-story,.report-counts,td,th,.report-details,code',
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1)
      )
    }),
  ).toBe(true)
}

test('touch controls, narrow portrait, landscape, large totals and unknown values fit', async ({
  browser,
  browserName,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: browserName !== 'firefox',
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
  })
  try {
    await page.goto('http://localhost:4189/')
    await button(page, label).tap()
    await expect(cells(page)).toHaveText(initial)
    await button(page, 'Control').tap()
    await expect(cells(page)).toHaveText(control)
    await button(page, 'Limited scan').tap()
    await checkLimited(page)
    await dialog(page).getByText('Commit roles and coverage').tap()
    await expect(dialog(page).locator('.roles')).toBeInViewport()
    await upload(page, value(limited))
    await checkLimited(page)
    await button(page, 'Reset report').tap()
    await expect(cells(page)).toHaveText(initial)
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [375, 812],
      [390, 844],
      [412, 915],
      [540, 720],
      [662, 375],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await fits(page)
      await button(page, 'Limited scan').tap()
      await fits(page)
      await button(page, 'After deletion').tap()
    }
    await page.setViewportSize({ width: 320, height: 568 })
    const high = {
      ...demo.after,
      current: { ...demo.after.current, trackedFiles: 100000 },
      historyIncludingHead: {
        ...demo.after.historyIncludingHead,
        distinctSensitivePaths: 400000,
        sensitivePathsAbsentFromHead: 400000,
      },
    }
    await upload(page, value(high))
    await expect(dialog(page)).toContainText('400,000')
    await fits(page)
    const unknown = {
      ...demo.before,
      status: 'incomplete',
      current: {
        author: 'unknown',
        committer: 'other',
        trackedFiles: null,
        sensitivePaths: null,
        submoduleLinks: null,
      },
      historyIncludingHead: {
        ...demo.before.historyIncludingHead,
        author: { githubNoreply: 0, unknown: 1, other: 0 },
        otherAddressesAbsentFromHead: null,
        githubNoreplyAddressesAbsentFromHead: null,
        sensitivePathsAbsentFromHead: null,
      },
      issues: [
        { code: 'identity', message: messages.identity },
        { code: 'missingTree', message: messages.missingTree },
      ],
    }
    await upload(page, value(unknown))
    await expect(dialog(page)).toContainText('File count unknown')
    await expect(cells(page)).toHaveText([
      'Unknown',
      'Unknown',
      '1',
      'Unknown',
      'Unknown',
      '1',
      'Unknown',
      'Unknown',
      '0',
    ])
    await fits(page)
    await dialog(page).getByText('Commit roles and coverage').tap()
    await fits(page)
    await button(page, 'Close').tap()
  } finally {
    await page.close()
  }
})

test('history examples, warnings, details and rejected imports pass automated accessibility checks in both themes', async ({
  page,
}) => {
  test.setTimeout(60000)
  await launch(page)
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await button(page, 'Switch to dark theme').click()
    await open(page)
    for (const stage of ['example', 'partial', 'details', 'error']) {
      if (stage === 'partial') await button(page, 'Limited scan').click()
      if (stage === 'details') {
        await upload(page, value(demo.after))
        await dialog(page).getByText('Commit roles and coverage').click()
      }
      if (stage === 'error') await upload(page, value({}))
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect
        .soft(
          result.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
          theme + ' ' + stage,
        )
        .toEqual([])
    }
    await button(page, 'View examples').click()
    await button(page, 'Close').click()
  }
})

test('standalone preview works from a cold file URL offline, with one picker and a real reviewed ZIP', async ({
  page,
}, info) => {
  await page.context().setOffline(true)
  const url = pathToFileURL(resolve('offline/PublicPeek.html')).href
  const verify = observe(page, url)
  await page.goto(url)
  await expect(dialog(page)).toBeVisible()
  await expect(cells(page)).toHaveText(initial)
  await expect(page.locator('input[type="file"]')).toHaveCount(1)
  await expect(page.locator('script[src],link[rel=stylesheet]')).toHaveCount(0)
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'none'/,
  )
  await button(page, 'Limited scan').click()
  await checkLimited(page)
  await dialog(page).getByText('How to import a report').click()
  await expect(dialog(page)).toContainText('after.json')
  await picker(page).setInputFiles(resolve('offline/control.json'))
  await expect(dialog(page)).toContainText('Imported report')
  await expect(cells(page)).toHaveText(control)
  await upload(page, value({}))
  await expect(dialog(page)).toContainText('Could not open')
  await button(page, 'View examples').click()
  await upload(page, value(limited))
  await checkLimited(page)
  await button(page, 'Close').click()
  await expect(page.getByText('Offline sample')).toBeVisible()
  await expect(page.locator('input[type="file"]')).toHaveCount(0)
  const expected = Object.fromEntries(
    sample
      .filter(([name]) => !['public/texture.bin', '.env.local', 'notes.md'].includes(name))
      .map(([name, v]) => [name, Buffer.from(v as string)]),
  )
  await download(page, expected, info.outputPath('standalone.zip'))
  await button(page, 'Reset').click()
  await button(page, 'Reset project').click()
  await open(page)
  await expect(cells(page)).toHaveText(initial)
  await verify(info)
})
