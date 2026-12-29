# Security

## Report a problem privately

Sign in to GitHub and [report a vulnerability privately](https://github.com/abdullahozguner/PublicPeek/security/advisories/new). You can also use **Security → Report a vulnerability** in the repository. See [GitHub’s reporting guide](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately) for how a private report works. Keep sensitive details out of public issues, pull requests and discussions.

Give the version, operating system, browser or command version, the steps and the difference between expected and actual behavior. Reproduce with a new fictional project. Omit real repositories, reports, credentials, addresses, local paths, screenshots of unrelated UI and raw logs. Describe an exposure in aggregate. If you discover a real secret, stop testing with that input.

## Trust boundary

- Use a trusted copy of the build and a clean browser profile. The production page runs local JavaScript and workers. A modified site, browser extension or operating system can see more than this app. A remote host can log initial asset requests.
- The folder picker and drops expose only the entries supplied by the browser. Unsupported paths, unreadable files or incomplete imports can prevent review. Do not rely on detection, filename rules or ignore patterns as proof of safety.
- The final archive contains original paths and bytes. A value can be hidden on screen and still leave in a ZIP. Review the selection and inspect the saved archive before sharing it.
- Run the [command](docs/HISTORY.md) only on trusted, local, self-contained repositories with a trusted Node and Git installation. It is a bounded metadata check. It cannot validate hostile Git data or establish remote visibility.
- A [report](docs/REPORTS.md) contains counts, which can be identifying. Schema validation does not authenticate its origin. Store it outside any folder you might share.

## Scope

Please include whether the problem affects the current web build, offline sample, CLI or a release download. Older report formats are retained for compatibility checks. See [tested versions](docs/VALIDATION.md) and [privacy limits](PRIVACY.md). This project makes no response-time or backport guarantee.
