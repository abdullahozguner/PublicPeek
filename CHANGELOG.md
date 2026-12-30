# Changelog

## v0.4.0 · main and live demo · 2026-12-30

- Review pasted logs or code in [Paste & Mask](https://abdullahozguner.github.io/PublicPeek/#paste). Try the fictional HTTP 401 example without opening a project. Inspect masked lines before approving a clipboard write.
- Keep folder selections, exports and Git reports separate from pasted text. The locally built offline HTML includes the same review flow.
- Accept v0.4.0 schema 1 reports alongside previously supported versions. The downloadable v0.3.0 release and its examples remain unchanged.

## [v0.3.0](https://github.com/abdullahozguner/PublicPeek/releases/tag/v0.3.0) · 2026-12-29

First public release. The [full app](https://abdullahozguner.github.io/PublicPeek/) reviews local folders. A separate offline HTML sample lets you explore a fictional project, import redacted reports and try a reviewed ZIP without a server. Source, static site and offline archives include SHA-256 checksums on the release page.

### Stable report support

- Import individual schema 1 reports from the actual v0.3.0 CLI. Retain compatibility with v0.2.1, v0.2.2 and v0.3.0-rc.1. An unrecognized version clears previous results and shows an error.
- Regenerate all four [report examples](docs/REPORTS.md) with the stable command. Test the viewer with those outputs and an independently created repository.

### Fixes

- Open the production app under a project directory as well as at the site root. Script and stylesheet paths now resolve relative to the page.
- Prevent a brief empty state during sample startup. Restore keyboard focus when leaving menus. Avoid offering the sample twice after reset.
- Reject ambiguous separators instead of silently turning a literal backslash into a ZIP folder.
- Retry intermittent missing-file reads seen in Windows WebKit with whole-second file timestamps. Bound attempts to the same selection. Short reads and permanent errors still discard the affected import.
- Report an unavailable Git demo as exit 1, distinct from partial coverage at exit 2. Explain the Node.js and Git requirements in command help.

### Verification and compatibility

- Added production tests for two static mounts, real file selection, fresh Git reports, reset, offline use and exact exports. [Validation details](docs/VALIDATION.md) include the platforms and gaps.
- Added local verification for both distributions, embedded fonts, content policies and dependency notices. Project code is now available under the [MIT license](LICENSE).

### Before upgrading

Reset discards in-memory work. Reopen the intended project and review the selection after loading a new build. Previously downloaded ZIPs are independent files. No saved project database or migration is involved.

## Earlier versions

- **v0.2.2** added a local report viewer, history examples and a sample-only offline build.
- **v0.2.1** added the read-only local history command and redacted JSON output.
- **v0.1.1** added a dedicated originals review and selection-specific confirmation.
- **v0.1.0** introduced the folder scanner, interactive sample, masked preview and ZIP export.
