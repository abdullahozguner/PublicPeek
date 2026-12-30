# Release validation

## v0.4.0 on main · 30 December 2026

On Linux x64 with Node.js 24.24.0 and Git 2.56.1, 197 unit tests and 36 Git command tests passed. The production build, standalone HTML, package verification, history demo and formatting checks passed. The four schema 1 examples were regenerated from the CLI. The previous report versions remain readable in this viewer.

All 38 Playwright browser tests passed against the production build with headless Chromium 158.0.8127.0 supplied through a local executable override. The first run identified a keyboard focus regression after project reset. The original test passed after restoring focus to **Choose folder**. The five [Paste & Mask browser tests](../tests/paste.spec.ts) cover approval, editing, denied clipboard access, offline use, project isolation, narrow layouts and automated accessibility checks.

A separate isolated browser check compared actual clipboard text with the approved preview. Layout checks used widths of 320, 390, 540, 768, 1024, 1280 and 1440 CSS pixels. The [fictional usability task](PASTE_PILOT.md) was rehearsed offline after startup. The nickname survived detection as intended, and editing it out preserved the error and retry count. This rehearsal provides no human usability results.

Windows, macOS, Safari, Firefox and physical devices were not retested for this change. The earlier results below apply only to v0.3.0.

## Archived release

**PublicPeek v0.3.0 · 29 December 2026.** These results cover local builds with fictional inputs. Counts are per environment, with intentional overlap. They describe the release checks and do not track future commits or the current state of the public site.

## Reproduction

| Environment | Tools | Result |
| --- | --- | --- |
| Windows x64, build 26300 | Node 24.22.1, npm 11.19.1, Git 2.55.0.windows.3, PowerShell 7.6.9 | 166 Vitest tests, 36 command tests and 11 independent Git comparisons passed. Repository inventories matched before and after the comparisons. |
| Ubuntu 24.04.5 LTS x64 on WSL2 | Linux Node 24.22.1, npm 11.19.1, Git 2.53.0 | 166 Vitest and 36 command tests passed on the Linux filesystem. |
| Ubuntu on WSL2, lower versions | Linux Node 24.12.0, npm 11.6.2, Git 2.45.2 | The same 166 and 36 tests passed. Stock Git 2.43.0 lacks the required offline flag. The check returned an error, no current counts and exit 1. |

The checks use clean lockfile installs with lifecycle scripts disabled, formatting, both TypeScript checks, both builds, the command demo in text and JSON, and [package verification](DEVELOPMENT.md). The five site assets, standalone HTML document and four individual reports matched byte for byte across the three builds. The package check matches eight license notices to installed dependencies.

## Production browser runs

| System | Browser under Playwright | Passed |
| --- | --- | ---: |
| Windows | Chrome 159.0.8154.113 | 33 |
| Windows | Edge 159.0.4402.78 | 33 |
| Windows | Firefox 162.0.1 | 30 |
| Windows | WebKit 27.2 | 30 |
| Ubuntu on WSL2 | Chromium headless shell 161.0.8219.4 | 33 |

The Chromium runs include two native drag tests and an extra phone touch flow. All engines cover narrow layouts and report interactions. Firefox uses a touch-enabled viewport without mobile device mode. Automated accessibility checks cover selected sample, review and history states in both themes. They cannot certify accessibility or replace testing with assistive technology.

- **Static files.** Serve only the built site on a temporary loopback port at `/` and `/projects/publicpeek/`. Each mount needs three initial requests. Disconnect, import a real synthetic directory, explicitly include a flagged file and a binary and exclude a text file. Check the exact five exported originals with Unicode, empty and binary content.
- **Report compatibility.** Open fresh v0.3.0 CLI output and the individual examples. Accept schema 1 from v0.2.1, v0.2.2 and v0.3.0-rc.1. Reject unsupported versions without displaying stale counts.
- **Isolation.** Import a fresh complete report from a different fictional repository. Replace it with a one-commit scan. Check the warning and confirm the full AI text, ZIP bytes and file selection are unchanged. Reject an invalid replacement without stale counts. Reset and reopen examples. GitHub visibility stays unknown.
- **Independent checks.** On Windows, .NET reopened ten downloads per browser. It compared the chooser output, two corrected selections, a report comparison pair, the offline sample and four mounted-site downloads against original names and bytes. The tests also compare generated reports with the archived examples.
- **Local behavior.** In measured production sessions there were no app network requests after load, WebSockets, cookies or project data found in the checked browser stores. The app used bundled fonts and blob workers. Browser UI activity is separate.
- **Standalone sample.** Start from disk with the network already disabled. Try each JSON example, a rejected replacement, both themes, reset and a ten-entry ZIP. This passed in eight Windows sessions covering the four browser builds above in desktop and touch layouts. Where a local-file storage API is blocked or unavailable, its contents cannot be inspected.

## Boundaries

These checks use the supplied browser engines and disposable projects. Playwright WebKit does not establish Safari support. Native macOS, Safari, physical iOS and Android devices, touch keyboards and assistive technology remain unverified. WSL2 used native Linux executables and a Linux filesystem on a Windows host. No separate Linux hardware was tested. Some Windows WebKit file reads with whole-second timestamps can report a transient missing file. The app retries the same selection within a fixed limit. A failed or short read still clears the affected import.

See the [local test commands](DEVELOPMENT.md), [hosting checklist](HOSTING.md) and [known privacy limits](../PRIVACY.md).
