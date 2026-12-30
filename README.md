<p align="center">
  <img src="src/logo.svg" width="72" height="72" alt="">
</p>
<h1 align="center">PublicPeek</h1>
<p align="center"><strong>Catch sensitive files before you share your code.</strong><br>Mask a pasted error, check a ZIP or inspect a local Git history report.</p>
<p align="center">
  <a href="https://github.com/abdullahozguner/PublicPeek/releases/tag/v0.3.0"><img src="docs/media/release.svg" height="21" alt="Release v0.3.0"></a>
  <a href="PRIVACY.md"><img src="docs/media/privacy.svg" height="21" alt="Local processing"></a>
  <a href="PRIVACY.md"><img src="docs/media/uploads.svg" height="21" alt="No file uploads"></a>
  <a href="LICENSE"><img src="docs/media/license.svg" height="21" alt="MIT license"></a>
</p>
<p align="center">
  <strong><a href="https://abdullahozguner.github.io/PublicPeek/">Open&nbsp;live&nbsp;demo&nbsp;→</a></strong> ·
  <a href="https://abdullahozguner.github.io/PublicPeek/#paste">Paste&nbsp;&amp;&nbsp;Mask</a> ·
  <a href="https://github.com/abdullahozguner/PublicPeek/releases/download/v0.3.0/PublicPeek-v0.3.0-offline.zip">v0.3.0&nbsp;offline&nbsp;ZIP</a> ·
  <a href="#quickstart">Run&nbsp;locally</a> ·
  <a href="#compare-git-histories">Git&nbsp;history</a>
</p>

**[Try the sample](https://abdullahozguner.github.io/PublicPeek/) without an account or your own files.** The sample has five findings. None are in the ZIP by default. Include `.env.local` to see two move into the selection. **The preview masks values. The ZIP keeps the originals.**

**You deleted the file. Git remembers.** Open **[View Git history report](#compare-git-histories)** in the demo. Two projects end with the same ten files, but one history still contains a deleted sensitive path and an earlier email address.

<picture>
  <source media="(max-width: 540px) and (prefers-color-scheme: dark)" srcset="docs/media/phone-dark.png">
  <source media="(max-width: 540px)" srcset="docs/media/phone.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.png">
  <img src="docs/media/desktop.png" alt="PublicPeek flags a sample configuration file. The tree shows ten selected originals. The comparison shows ten masked text files and twelve simulated GitHub files.">
</picture>

## Mask a terminal error

[Open Paste & Mask](https://abdullahozguner.github.io/PublicPeek/#paste) and choose **Try example** → **Review text**. The preview keeps the HTTP 401 error and retry count. Three lines containing a credential, an email and a local path become `[masked]`.

Check every remaining line. Use **Edit input** to remove anything the checks missed. Confirm **I reviewed the text above** and choose **Copy preview**. If clipboard access is unavailable, copy the selected preview manually. Clear the text or close the dialog when done.

The app never reads the clipboard automatically. Text stays separate from the ZIP and Git report. [Limits and clipboard privacy](PRIVACY.md#paste--mask) · [Try the usability task](docs/PASTE_PILOT.md)

## Review a ZIP

1. In **orbit-web**, 10 of 13 files start included. Look at `.env.local`. The filename and a possible credential are flagged. The preview masks the value.
2. In this fictional sample, choose **Review & include**, then **Include original**. The ZIP now has 11 files. Open **Review ZIP** and see which file needs attention.
3. Choose **Exclude** beside `.env.local`. Check the remaining ten paths and confirm the selection. **Download original files (.zip)** saves `publicpeek-reviewed.zip`. Any selection change clears the confirmation.
4. Open **View Git history report** to see why deleting a file can leave a trace. **Reset** clears the session.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/desktop-zip.png">
  <img src="docs/media/walkthrough.gif" alt="Recorded walkthrough of the sample. Include a flagged file, remove it during ZIP review, confirm the remaining originals, download and compare complete and partial Git reports.">
</picture>

[Desktop ZIP review](docs/media/desktop-zip.png) · [Mobile ZIP review](docs/media/mobile.png) · [Mobile report](docs/media/mobile-history.png) · [Dark theme](docs/media/desktop-dark.png)

| Sharing option | What a recipient could see |
| --- | --- |
| ZIP archive | Selected relative paths and original bytes. **Masking never changes a ZIP.** |
| AI text | Text from selected, scanned files with recognized matches masked. You decide whether to copy it. No AI service is connected. |
| GitHub | A fixed simulation for the sample. Real folders show **Unknown** because a folder cannot establish tracking, ignore rules or repository visibility. |

Choose or drop a folder, or use **Choose files** in the adjacent menu. PublicPeek creates ZIPs. To inspect files inside a trusted archive, extract it first. Check the manifest against what you meant to share. Use `/` to search, Tab and arrow keys to navigate, Space to change a checkbox and Escape to close dialogs. On narrow screens switch between **Files** and **Inspect**.

## Quickstart

Choose the [full browser app](https://abdullahozguner.github.io/PublicPeek/) for folders and drops. It works offline after startup. A refresh needs the static files again. The v0.3.0 download predates Paste & Mask and cannot import v0.4.0 reports. To try the earlier sample offline, extract the [offline ZIP](https://github.com/abdullahozguner/PublicPeek/releases/download/v0.3.0/PublicPeek-v0.3.0-offline.zip) and open `PublicPeek.html` in a browser. This [standalone trial](docs/REPORTS.md#standalone-offline-trial) supports the built-in project and import of one redacted report at a time. External project selection is disabled.

<a href="#quickstart"><img src="docs/media/node.svg" height="21" alt="Node.js 24.12 or later"></a>
<a href="docs/HISTORY.md"><img src="docs/media/git.svg" height="21" alt="Git 2.45 or later for the history command"></a>

To run the full app locally from source, use **Node.js 24.12+** with npm and Git. Only cloning and uncached dependency installation require network access.

```sh
git clone https://github.com/abdullahozguner/PublicPeek.git
cd PublicPeek
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm run preview
```

Open [localhost:4173](http://localhost:4173/). Stop the preview with Ctrl+C. If the port is busy, use `npm run preview -- --port 4174` and open the address printed by Vite. In PowerShell use `npm.cmd` if script execution is restricted. To build the separate sample, run `npm run build:offline`. See [static hosting](docs/HOSTING.md) for serving a prebuilt copy.

## Compare Git histories

The browser shows sample reports or a JSON report you import. The read-only command checks commit metadata and paths reachable from local `HEAD`. It skips file contents and unrelated branches.

| Sample report | What it shows |
| --- | --- |
| **After deletion** | A committed file disappeared from the latest tree. Its path and an earlier email address still appear in history. |
| **Control** | The same final files, with neither finding in history. |
| **Limited scan** | Only the latest commit was checked. Zero findings here are inconclusive. |

<details>
  <summary>Watch the three synthetic reports change (12 seconds)</summary>

  <p align="center"><img src="docs/media/history.gif" width="620" alt="After deletion counts one earlier email and one earlier sensitive path. Control counts neither. Limited scan warns that it missed the earlier commit."></p>
</details>

Try it in the source directory with Node.js 24.12+ and **Git 2.45+**. The demo and command work without installing npm packages.

```sh
node scripts/history-demo.ts
node history/cli.ts --help
```

To inspect a trusted, self-contained local repository, replace the example path. Use a fresh UTF-8 output file **outside** every project you might share. Redirection can overwrite files.

```sh
node history/cli.ts --json "../my-project" > ../report.json
```

Choose **Import JSON** or try [a synthetic report](docs/examples/after.json). The browser never runs Git. It cannot verify the source or age of a report. Imported counts stay separate from the selection, AI text, ZIP and simulation. See the [command guide](docs/HISTORY.md) and [report examples](docs/REPORTS.md).

## Limits

- Hints can miss sensitive information or flag harmless text. Review paths and original contents before sharing. No check can guarantee safety.
- The browser accepts up to 1,500 files and 32 MiB of non-Git data. Text scanning is limited to 512 KiB per file. Binary, unscanned and flagged files start excluded. Recognized Git metadata stays locked.
- The command examines local HEAD and reachable parents, including merges. It skips file contents, working changes, messages and unrelated branches. Exit 0 means complete or an unborn HEAD, 2 incomplete and 1 unavailable or invalid usage.
- GitHub Pages handles normal requests for the web app. Use a reviewed local build to avoid contacting a host when opening it. Read the [privacy model](PRIVACY.md).
- Paste & Mask was checked with fictional data in Chromium on Linux. Earlier v0.3.0 checks covered Windows and Linux under WSL2. Touch layouts were emulated. Native macOS, Safari and physical phones remain unverified. See [environments and coverage](docs/VALIDATION.md).

## Project

[Releases and SHA-256 checksums](https://github.com/abdullahozguner/PublicPeek/releases/tag/v0.3.0) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Development](docs/DEVELOPMENT.md) · [Roadmap](ROADMAP.md)

PublicPeek is available under the [MIT license](LICENSE). Bundled libraries, fonts and build helpers retain their [third-party notices](public/THIRD-PARTY-NOTICES.txt). There is no npm package.
