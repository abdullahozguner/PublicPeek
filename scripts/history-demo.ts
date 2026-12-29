import { checkHistory } from '../history/scan.ts'
import { render } from '../history/report.ts'
import { demoFiles, fixture, fictional } from './history-fixtures.ts'

function initialFiles(repo: ReturnType<typeof fixture>) {
  for (const [path, contents] of Object.entries(demoFiles)) repo.put(path, contents)
  repo.put('README.md', 'First edition')
}

async function demo() {
  const example = fixture()
  try {
    initialFiles(example)
    example.put('.env.orbit', 'DUMMY=fictional')
    example.commit(fictional)
    const before = await checkHistory(example.dir)
    example.git('rm', '--quiet', '--', '.env.orbit')
    example.put('README.md', demoFiles['README.md'])
    example.commit()
    const after = await checkHistory(example.dir)
    const comparison = fixture()
    try {
      initialFiles(comparison)
      comparison.commit()
      comparison.put('README.md', demoFiles['README.md'])
      comparison.commit()
      if (example.git('rev-parse', 'HEAD^{tree}') !== comparison.git('rev-parse', 'HEAD^{tree}'))
        throw new Error()
      const control = await checkHistory(comparison.dir)
      return { before, after, control }
    } finally {
      comparison.cleanup()
    }
  } finally {
    example.cleanup()
  }
}

try {
  const args = process.argv.slice(2)
  if (args.length && (args.length > 1 || args[0] !== '--json')) throw new Error()
  const reports = await demo()
  const steps = [
    '1 / A fictional address and a dummy configuration are committed.',
    '2 / The configuration is deleted. Both roles switch to GitHub noreply.',
    '3 / Control with the same final tree and only GitHub noreply in both commits.',
  ]
  const results = Object.values(reports)
  const output = args.length
    ? JSON.stringify(reports, null, 2)
    : results.map((report, i) => steps[i] + '\n\n' + render(report)).join('\n\n\n')
  process.stdout.write(output + '\n')
  if (results.some((report) => report.status === 'error')) process.exitCode = 1
  else if (results.some((report) => report.status !== 'complete')) process.exitCode = 2
} catch {
  process.stderr.write(
    'Demo unavailable. Use Node.js 24.12 or newer, Git 2.45 or newer and a writable temporary directory. Only --json is optional.\n',
  )
  process.exitCode = 1
}
