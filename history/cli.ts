import { checkHistory } from './scan.ts'
import { issue, limits, newReport, render, type Report } from './report.ts'

const help = [
  'PublicPeek  /  Git history  v' + newReport().version,
  '',
  '  node history/cli.ts [--json] [--max-commits N] <repository-root>',
  '  node history/cli.ts --help | --version',
  '',
  'Requires Node.js 24.12 or newer and Git 2.45 or newer with offline reads.',
  'Choose a trusted local Git root or bare repository. Use . for the current root.',
  'The check reads local HEAD and its parents. It does not fetch or edit anything.',
  'Use -- before a path starting with a dash. Use --json for a redacted v1 report.',
  'The commit limit can be lowered from ' + limits.commits + '.',
  '',
  'Exit 0  Complete or unborn HEAD. Check the findings even on success.',
  'Exit 1  Invalid request or check unavailable.',
  'Exit 2  Incomplete check. Do not rely on zero counts.',
].join('\n')

function parse(args: string[]) {
  let root: string | undefined
  let max: number | undefined
  let json = false
  let options = true
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (options && arg === '--') options = false
    else if (options && arg === '--json' && !json) json = true
    else if (options && arg === '--max-commits' && max === undefined) {
      const next = args[++i]
      if (!/^[1-9]\d*$/.test(next) || Number(next) > limits.commits) return
      max = Number(next)
    } else if ((options && arg.startsWith('-')) || root !== undefined) return
    else root = arg
  }
  return root ? { root, max, json } : undefined
}

function output(report: Report, json: boolean) {
  process.exitCode = report.status === 'error' ? 1 : report.status === 'incomplete' ? 2 : 0
  process.stdout.write((json ? JSON.stringify(report, null, 2) : render(report)) + '\n')
}

// A closed pipe must not dump a stack or installation path to the terminal.
process.stdout.on('error', () => {
  process.exitCode = 1
})
const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--help') process.stdout.write(help + '\n')
else if (args.length === 1 && args[0] === '--version') process.stdout.write(newReport().version + '\n')
else {
  const request = parse(args)
  if (request) output(await checkHistory(request.root, request.max), request.json)
  else {
    const report = newReport()
    issue(report, 'usage')
    output(report, args.includes('--json'))
  }
}
