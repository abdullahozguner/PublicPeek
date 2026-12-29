import { test, expect } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { fixture, fictional } from '../scripts/history-fixtures.ts'

// Serve only the actual static artifact under one mount. No fallback routes or Vite rewrites.
async function mount(base: string) {
  const root = resolve(process.env.PEEK_STATIC_DIR || 'dist')
  const index = await readFile(join(root, 'index.html'))
  const assets = await readdir(join(root, 'assets'))
  expect(assets).toHaveLength(2)
  const files = new Map<string, [string, Buffer]>([[base, ['text/html', index]]])
  for (const file of assets) {
    expect(file).toMatch(/^index-[\w-]+\.(css|js)$/)
    files.set(base + 'assets/' + file, [
      file.endsWith('.css') ? 'text/css' : 'text/javascript',
      await readFile(join(root, 'assets', file)),
    ])
  }
  const requests: string[] = []
  const server = createServer((req, res) => {
    const path = req.url || ''
    requests.push(req.method + ' ' + path)
    const file = files.get(path)
    if (!file || req.method !== 'GET') return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': file[0] + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    })
    res.end(file[1])
  })
  await new Promise<void>((done, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', done)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Missing loopback server')
  return {
    url: 'http://127.0.0.1:' + address.port + base,
    requests,
    expected: [...files.keys()].map((p) => 'GET ' + p).sort(),
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}

async function reports(output: string) {
  // This repository is deliberately unrelated to the folder selected in the viewer.
  const repo = fixture()
  try {
    repo.put('index.md', 'One')
    repo.put('.env.old', 'Fictional')
    repo.commit(fictional)
    repo.git('rm', '--quiet', '--', '.env.old')
    repo.put('index.md', 'Two')
    repo.commit()
    for (const partial of [false, true]) {
      const args = partial ? ['--max-commits', '1'] : []
      const cli = spawnSync(process.execPath, ['history/cli.ts', '--json', ...args, repo.dir], {
        windowsHide: true,
        timeout: 25000,
      })
      expect(cli.status).toBe(partial ? 2 : 0)
      expect(cli.stderr.length).toBe(0)
      const data = JSON.parse(cli.stdout.toString())
      expect(data.status).toBe(partial ? 'incomplete' : 'complete')
      expect(data.current.trackedFiles).toBe(1)
      expect(data.historyIncludingHead.otherAddressesAbsentFromHead).toBe(partial ? 0 : 1)
      expect(data.historyIncludingHead.sensitivePathsAbsentFromHead).toBe(partial ? 0 : 1)
      await writeFile(join(output, partial ? 'partial-report.json' : 'full-report.json'), cli.stdout)
    }
  } finally {
    repo.cleanup()
  }
  await writeFile(join(output, 'unsupported.json'), '{"schemaVersion":2,"name":"NEVER_RENDER"}')
}

const share = {
  'index.md': Buffer.from('\ufeff# Orbit\r\n'),
  'docs/東京.txt': Buffer.from('Hello ☀\n'),
  'src/empty.txt': Buffer.alloc(0),
  '.env.local': Buffer.from('ORBIT_TOKEN=fictional_demo_only\r\n'),
  'texture.bin': Buffer.from([0, 233, 255, 0, 10]),
}
const text = [
  '--- index.md ---\n# Orbit\n',
  '--- docs/東京.txt ---\nHello ☀\n',
  '--- src/empty.txt ---\n',
  '--- .env.local ---\n[masked]\n',
].sort()

for (const base of ['/', '/projects/publicpeek/']) {
  const small = base !== '/'
  test.describe('Static deployment at ' + base, () => {
    test.use({
      hasTouch: small,
      viewport: small ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      colorScheme: small ? 'dark' : 'light',
    })
    test('offline worker, original bytes and independent CLI reports', async ({ page }, info) => {
      test.setTimeout(75000)
      const site = await mount(base)
      const folder = info.outputPath('static-sample')
      const events: string[] = []
      const workers: string[] = []
      page.on('console', (msg) => events.push(msg.type()))
      page.on('pageerror', () => events.push('pageerror'))
      page.on('websocket', () => events.push('socket'))
      page.on('worker', (w) => workers.push(w.url().split(':')[0]))
      page.on('request', (req) => {
        if (!req.url().startsWith(site.url) && !/^(blob:|data:)/.test(req.url()))
          events.push('unexpected request')
      })
      const button = (name: string | RegExp) =>
        page.getByRole('button', { name, exact: typeof name === 'string' })
      const hit = (name: string | RegExp) => (small ? button(name).tap() : button(name).click())
      const choose = async (action: string, path: string) => {
        const wait = page.waitForEvent('filechooser')
        await hit(action)
        await (await wait).setFiles(path)
      }
      const readText = async () => {
        await hit(/^AI text/)
        await hit('Preview text')
        const contents = await page.getByRole('dialog').locator('pre').textContent()
        expect(contents?.split(/\n\n(?=--- )/).sort()).toEqual(text)
        await hit('Close')
        return contents
      }
      const archive = async (phase: string) => {
        await hit('Review ZIP')
        const name = 'Download original files (.zip)'
        await expect(button(name)).toBeDisabled()
        const box = page.getByRole('checkbox', { name: /I reviewed/ })
        if (small) await box.tap()
        else await box.check()
        const wait = page.waitForEvent('download')
        await hit(name)
        const file = info.outputPath('static-' + phase + '.zip')
        await (await wait).saveAs(file)
        const bytes = await readFile(file)
        const unzip = unzipSync(bytes)
        expect(bytes.readUInt16LE(bytes.length - 12)).toBe(Object.keys(share).length)
        expect(Object.keys(unzip).sort()).toEqual(Object.keys(share).sort())
        for (const [p, data] of Object.entries(share)) expect(data.equals(unzip[p]), p).toBe(true)
        return bytes
      }
      try {
        await page.goto(site.url)
        expect([...site.requests].sort()).toEqual(site.expected)
        await page.context().setOffline(true)
        await expect(page.getByText('Sample project', { exact: true })).toBeVisible()
        expect(
          await page.evaluate(async () => {
            await document.fonts.ready
            await document.querySelector('img')!.decode()
            return (
              document.fonts.check('14px Inter') &&
              document.fonts.check('14px Jet') &&
              Array.from(document.fonts).filter(
                (face) => ['Jet', 'Inter'].includes(face.family) && face.status === 'loaded',
              ).length === 2
            )
          }),
        ).toBe(true)
        await expect(page.locator('html')).toHaveAttribute('data-theme', small ? 'dark' : 'light')
        for (const [name, data] of Object.entries({ ...share, 'omit.txt': Buffer.from('Omit me') })) {
          const path = join(folder, name)
          await mkdir(dirname(path), { recursive: true })
          await writeFile(path, data)
        }
        await reports(info.outputDir)
        await choose('Choose folder', folder)
        await expect(page.getByRole('heading', { name: 'static-sample' })).toBeVisible()
        await expect(page.locator('.stats')).toContainText('4 included')
        const box = (path: string) =>
          page.getByRole('checkbox', { name: 'Include ' + path, exact: true })
        for (const path of ['omit.txt', '.env.local', 'texture.bin']) {
          const input = box(path)
          if (small) await input.tap()
          else {
            await input.focus()
            await page.keyboard.press('Space')
          }
          if (path !== 'omit.txt') await hit('Include original')
        }
        await expect(page.locator('.stats')).toContainText('5 included')
        const ai = await readText()
        const zip = await archive('before')
        await hit('View Git history report')
        await choose('Import JSON', info.outputPath('full-report.json'))
        await expect(page.getByText('Local history check complete')).toBeVisible()
        await choose('Replace JSON', info.outputPath('partial-report.json'))
        await expect(page.getByRole('alert')).toContainText('History check incomplete')
        await expect(page.getByRole('alert')).toContainText('1-commit limit')
        await hit('Close')
        await expect(button(/^GitHub/)).toContainText('Unknown')
        expect(await readText()).toEqual(ai)
        expect((await archive('after')).equals(zip)).toBe(true)
        await hit('View Git history report')
        await choose('Replace JSON', info.outputPath('unsupported.json'))
        await expect(page.getByRole('alert')).toContainText('Could not open this report')
        await expect(page.getByRole('dialog').locator('table')).toHaveCount(0)
        await expect(page.locator('body')).not.toContainText(/NEVER_RENDER|fictional_demo_only/)
        await hit('View examples')
        await hit('Close')
        await hit('Reset')
        await hit('Reset project')
        await expect(page.getByRole('heading', { name: 'static-sample' })).toHaveCount(0)
        await expect(button('Try sample')).toBeVisible()
        await hit('View Git history report')
        await expect(page.getByText('Synthetic examples')).toBeVisible()
        await hit('Close')
        expect(site.requests).toHaveLength(3)
        expect(events).toEqual([])
        expect(workers.length).toBeGreaterThanOrEqual(4)
        expect(workers.every((v) => v === 'blob')).toBe(true)
        expect(await page.context().cookies()).toEqual([])
        expect(
          await page.evaluate(async () => [
            localStorage.length,
            sessionStorage.length,
            (await indexedDB.databases()).length,
            (await caches.keys()).length,
            (await navigator.serviceWorker.getRegistrations()).length,
          ]),
        ).toEqual([0, 0, 0, 0, 0])
        await writeFile(
          info.outputPath('distribution.json'),
          JSON.stringify({
            base,
            requests: site.requests,
            workers: workers.length,
            zipBytes: zip.length,
            entries: Object.keys(share).length,
            events,
          }),
        )
      } finally {
        site.close()
      }
    })
  })
}
