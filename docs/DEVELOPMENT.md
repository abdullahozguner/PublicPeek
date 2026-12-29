# Development

PublicPeek has two separate entry points. The browser application uses React 19, TypeScript and Vite. Its production artifact is a static directory served on loopback for testing. The Git companion is an offline Node.js command. No processing server, database, authentication or runtime credentials are required.

## Local loop

Use Node.js 24.12+ with npm, Git 2.45+ with offline object reads and a local Chrome installation. The lockfile pins dependencies. Use `npm.cmd` on Windows if necessary.

| Command | Purpose |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund` | Install exact dependencies locally without package lifecycle scripts. |
| `npm run dev` | Start Vite with hot reload. Use fictional input only. |
| `npm run test` | Run the Vitest rule, import, model and archive checks followed by the native Node history tests. |
| `npm run test:history` | Type-check the command separately and run synthetic Git tests. |
| `node scripts/history-demo.ts --json` | Generate three redacted reports in temporary synthetic repositories. Omit the flag for English output. |
| `pwsh -NoProfile -File scripts/verify-history.ps1` | Compare CLI output with independent Git commands and filesystem inventories in PowerShell 7. |
| `npm run build` | Type-check browser code and tests and generate `dist/`. |
| `npm run build:offline` | Build `offline/PublicPeek.html` in memory, check the bundle and content policy, then write the standalone file and four optional redacted JSON examples. |
| `npm run verify:package` | After both builds, verify the version, npm publishing guard, license, lockfile, eight notices, file lists, social image, fonts, sample JSON, worker and content policies. Print SHA-256 digests. |
| `npm run preview` | Serve the production build on [localhost:4173](http://localhost:4173/). |
| `npm run test:browser` | Rebuild the standalone preview, serve the existing production build on localhost port 4189 and run Playwright. |
| `npm run check` | Run unit tests, production build and browser tests in order. |
| `npm run format:check` | Verify source formatting. |
| `npm run screenshots` | Capture the sample and flagged ZIP reviews on localhost port 4191 into `test-results/screenshots/` and `test-results/review-images/`. |
| `node scripts/history-images.mjs` | Import the demo’s ten final files with the chooser, inspect both layouts offline and verify both exports in `test-results/history-images/`. |
| `node scripts/report-images.mjs` | Capture desktop and emulated phone views of the production report viewer, disconnected after load. |
| `pwsh -NoProfile -File scripts/verify-reports.ps1` | Compare the before and after report ZIPs, standalone download, four mounted-site exports and four actual CLI outputs after a full browser run. |

Playwright starts fresh browser contexts. By default it uses the installed Chrome channel. To use installed Edge, run `$env:PEEK_CHANNEL='msedge'` in a temporary PowerShell session before the browser command. The optional values `chromium`, `firefox` and `webkit` select the corresponding Playwright builds. If needed, set `PLAYWRIGHT_BROWSERS_PATH` to an isolated test directory and run `npx --no-install playwright install chromium firefox webkit` with that same variable set. These downloads are for testing only. Native directory drag injection and the original phone review test run on the Chromium channels. The report touch checks run across engines, with touch and a narrow viewport in Firefox instead of mobile device mode.

`tests/distribution.spec.ts` uses a temporary loopback file server that serves only the production files at `/` or `/projects/publicpeek/`. There is no root fallback. The test selects a real synthetic directory, changes a report from an independent fixture, compares AI text and ZIP bytes, rejects invalid JSON and resets while disconnected. To check an extracted static archive, set `PEEK_STATIC_DIR` to its absolute root for the package check and browser run. `PEEK_OFFLINE_DIR` points the package check at the extracted six-file trial. The normal browser suite also exercises a fresh build of the standalone file. Independently open the extracted HTML with networking already disabled.

Each test run replaces the ignored test-results directory. Copy evidence before another run. On PowerShell 7, run `./scripts/verify-zip.ps1` after the chooser test to read the downloaded archive through .NET independently. The script checks the expected seven names, lengths and bytes against the synthetic input files. Run `./scripts/verify-review.ps1` after the full suite to check both corrected 11-file exports with the .NET ZIP reader. It derives the expected bytes from the sample fixture and explicit omissions without calling the selection model or archive writer.

## Local history command

Read [the command guide](HISTORY.md) before changing scope or interpretation. The command uses native Node TypeScript stripping. Keep its imports explicit and use erasable TypeScript. `tsconfig.history.json` checks the separate dependency graph. No production package or Git library is needed. Only the dependency-free filename expression in `src/sensitive.ts` and the data contract in `history/schema.ts` are shared with the browser.

1. `history/cli.ts` accepts a single explicit root and prints only a report. `history/report.ts` sets the package version, records issues and renders text. `history/schema.ts` owns the contract, limits and fixed vocabulary. Keep exception text and repository values out of it.
2. `history/git.ts` validates the local layout, creates a restricted child environment and resolves exact HEAD. A revision expression can fall back to a tag named HEAD on an unborn branch. Keep the exact-ref check. Never rely on the current index.
3. `history/objects.ts` reads framed metadata through a single local Git process. Check type and size before requesting contents. Ask only for availability information about blobs. `history/parse.ts` reads structural headers and binary tree records without decoding message text or normalizing path keys.
4. `history/scan.ts` visits the tip first and deduplicates merge parents and tree/prefix pairs. The history sets therefore contain the entire tip if that baseline succeeded. Subtracting the tip set sizes gives historical-only counts. Never turn an unavailable comparison into a zero.
5. The demo and tests use disposable fixtures only. Run `scripts/verify-history.ps1` separately. It uses its own synthetic data, Git’s revision walk, original email format fields, a full tree listing per commit and an explicit list of expected names. It checks working files, index, configuration, refs, logs and objects for changes. The test inventory contains local metadata and must stay in memory.

## Browser data flow

1. `src/imports.ts` reads the browser selection synchronously before the drop store expires, then drains directory batches until empty. A single root is removed. Individual file selection carries a visible warning about unavailable paths.
2. `src/paths.ts` normalizes separators and validates names before reading. Compatibility normalization with case folding is used for collision checks. Export retains the original spelling of accepted paths. A directory cannot also be a file.
3. `src/worker.ts` receives the entire batch. `src/scan.ts` skips recognized Git metadata bodies, captures each other file in a single successful read and records byte length, findings and masked preview. `src/fileRead.ts` retries only a transient missing-file error for whole-second File timestamps, at most 24 attempts total against the same File. A final error or short read aborts the batch. Progress events contain counts. The worker transfers snapshot buffers to the page and is terminated.
4. `src/model.ts` derives output membership, included findings, excluded counts, unscanned counts and assembled text. Selection is keyed by validated paths. The review groups files with hints first, preserves input order within groups and counts each affected file once. Grouping does not change the export order. `src/sample.ts` alone supplies the fixed fictional repository membership.
5. `src/main.tsx` manages imports, cancel, reset, explicit inclusion and download. `FileTree.tsx`, `Preview.tsx`, `PagedText.tsx` and `Dialogs.tsx` display the same snapshots. Strings render through React text nodes. The text pager splits without cutting surrogate pairs. `ZipReview.tsx` handles both manifest and confirmation views. It receives the same immutable selection as the tree and preview. Changes invalidate the approval reference. `Modal.tsx` provides native dialog focus and a shared inclusion prompt for flagged or unscanned files.
6. After final confirmation, a fresh worker receives copies of only the selected snapshots and an explicit path list. `src/archive.ts` revalidates membership and lengths, writes ZIP local headers and central records, checks the layout and returns one buffer. No intermediate or partial archive is downloaded. A short-lived object URL is revoked after download initiation or reset.

The writer uses classic ZIP method 0, UTC-independent fixed date fields, UTF-8 flags and CRC-32. The size and count limits keep all values within classic ZIP bounds. Tests use an independent decoder, raw header checks and Node’s CRC implementation. The app ships no ZIP reader or decompressor.

## History report viewer

Read [the viewer guide](REPORTS.md). `HistoryDialog.tsx` receives report state and dismissal callbacks only. Its single hidden picker is mounted only while the dialog is open. The page invalidates the current result when a replacement is chosen. It detaches and aborts a previous FileReader and rejects a stale callback even if a read is delivered late. A ten-second timeout, a short read or an invalid file leaves no result. Closing a finished report keeps the aggregate projection. The project reset clears it.

`historyReport.ts` checks size, UTF-8, JSON, duplicate fields, integer spelling, exact keys, supported schema and CLI versions, fixed text, diagnostic combinations, count bounds and cross-field consistency. It projects classifications, bounded numbers, status and issue codes. The UI uses its own strings and the bundled message vocabulary. Keep fixture imports pinned to the reviewed M2.1 outputs. A new version requires an explicit compatibility check before extending the allowlist.

`tests/report.spec.ts` creates two independent temporary Git repositories and checks their final tree IDs. It captures four redacted CLI outputs and compares them with the archived values before opening them through the picker. The command tests also feed error and partial JSON to the browser decoder. Do not record the temporary directories or Git object IDs in handoff material.

## Offline trial build

`scripts/build-offline.mjs` uses the same entry with Vite mode `offline`. It inlines the stylesheet, module, content hashes and third-party notices. It refuses extra chunks, external fonts, unbundled imports and project pickers. It does not modify `dist/`. The preview opens at the report viewer. Folder, multi-file and drop input are disabled. The single explicit report picker remains available. The sample is the only project. The page converts its built-in File objects to buffers before worker transfer because some local-file WebKit workers cannot read File blobs. Both builds use the same scanner and ZIP writer.

Test the extracted HTML with networking disabled before navigation. Verify that only the exact local document, bundled data and worker URLs are used. Browser-owned downloads UI is recorded separately. Local-file storage APIs can be unavailable. Report this separately from checks that returned zero. Use a fresh profile for each browser. The standard production page must also work disconnected after the initial document and assets load.

## Privacy invariants for changes

- Render input as inert text. Do not use raw HTML, dynamic imports, selected asset URLs or embedded document viewers.
- Worker failures must not contain source, values, absolute paths or arbitrary exception messages. Keep a cancelled job from replacing later state.
- The same path set must drive the count, proposed manifest and ZIP. An exclusion must not change the original or fixed GitHub sample. Masking affects previews only.
- The build embeds the worker in JavaScript, the SVG logo in HTML and JavaScript, and the local WOFF2 fonts in CSS. This avoids late icon requests and duplicate WebKit preloads. Tests disconnect at the page load event, decode the logo and load both fonts before importing a project. Keep the production content security policy in the HTML and preview headers. Its connection policy denies app network connections. Vite development hot reload is separate.
- Do not add a service worker, persistent project state, logs, telemetry or external asset dependencies. Check browser requests after loading, including offline imports, downloads and reset.
- Preserve the explicit boundaries and limitations in [PRIVACY.md](../PRIVACY.md). Keep Node and Git code outside browser bundles, including development servers and workers.

## Visual review

The logo uses a navy square and an orange eye with a white pupil. The three sharing illustrations are inline SVG. The desktop workspace keeps the tree adjacent to the comparison and file details. Below 801 CSS pixels, a sticky control switches between the tree and inspection without losing the selection. Check both themes, long names, disabled actions, phone touches, keyboard focus and dialogs. Inspect the generated PNGs before saving evidence. Current documentation images live in `docs/media/`. Keep real file names and operating system UI out of captures. Compare both themes with the actual build using synthetic data. See [validation](VALIDATION.md) and [static hosting](HOSTING.md) before preparing any archive.
