# Privacy and limitations

## What stays in the browser

The production app loads its own static HTML, JavaScript and CSS. The logo, worker and both fonts are bundled in these files. Files enter through a browser picker or drop. A local worker reads the browser-provided files as data. The app does not run source code, render HTML or SVG from selected files, resolve imports, invoke Git, upload content or call an AI service. The simulation has no connection to GitHub.

No application analytics, telemetry, cookies, local or session storage, IndexedDB, service workers or Cache Storage are used. The app never writes selected content to its own logs. The browser may cache the application assets. Browser extensions, OS facilities, download history, crash reporting and cloud-synced directories are outside PublicPeek’s control.

The [live site](https://abdullahozguner.github.io/PublicPeek/) is served by GitHub Pages. GitHub receives the ordinary requests for the page, module and stylesheet and [logs visitor IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection). PublicPeek processes selected files and reports in the loaded page. You can disconnect before selecting anything. A refresh requires access to the assets again. To keep startup requests local too, [run a reviewed copy on loopback](README.md#quickstart). The standalone HTML sample opens from disk and disables external project selection.

The worker and page use memory for bytes, paths, masked text, findings and the selection. A large export can briefly require several copies. Reset ends active work, releases the download URL, clears file controls, overwrites the current mutable snapshot buffers and discards the project, previews, search and selection. Loading a replacement also clears the current review, even if the replacement fails. The theme is a tab preference and lasts until reload. JavaScript cannot promise secure erasure of strings, browser-managed file objects or earlier memory copies. Reload starts a fresh sample.

## What gets checked

The scanner looks for common sensitive names, credential assignments and token shapes, private-key headers, email-like strings, common Windows, UNC and Unix paths, and private-note language. File paths are project-relative. Line numbers refer to the decoded source. Each category can produce a hint per matching line. Filename findings can exist even when the file body is unscanned.

Preview masks hide full matching lines. Certain sensitive filenames, notes and key material cause the entire nonempty content to be hidden. Short conventional variable names can appear beside a mask. A recognized email or credential in a path segment is replaced on screen with a masked label. File numbers distinguish otherwise identical labels. Other names and unmatched content remain visible. File names, comments and source can themselves be private.

This is a heuristic review. It can miss material such as split or encoded credentials, uncommon paths, secrets with unusual syntax, names in other languages, personal details in images and data embedded in archives. It can also flag harmless examples. There is no online validation or comprehensive classification.

| Limit | Behavior |
| --- | --- |
| 1,500 files, including visible Git entries | Reject a larger input as a whole. |
| 32 MiB of non-Git source bytes | Reject larger projects. Use smaller subsets. |
| 512 KiB per text file | Larger files remain unscanned. |
| UTF-8, up to 20,000 lines and 100 findings per scanned file | Reject invalid text, control-heavy content and common binary formats from text preview. Stop at excessive complexity. Counts for an interrupted scan are partial. |
| 40 path components, 255 UTF-8 bytes per component, 4,096 bytes per path | Reject unsafe, unsupported, conflicting or duplicate normalized paths. |

Unscanned files and all files with hints start excluded. To add one, inspect its original outside PublicPeek and explicitly choose **Include original**. A binary, oversized or otherwise unscanned file can enter a reviewed ZIP but never AI text.

## Reviewing the selection

The included list puts files with findings and unscanned files first. A file with several findings still counts once toward the attention total. A file with a sensitive name and an unscanned body appears in both category counts and once in the total. A file with no findings can still expose private data.

**Exclude** removes the entry from the ZIP and any corresponding AI text. The **Excluded** list allows a fresh review before restoring flagged or unscanned entries. Recognized Git metadata stays locked. Approval applies only to the exact selection on screen. The download button stays disabled until the nonempty selection is confirmed.

## What leaves the tab

**Only an explicit ZIP download writes a project artifact.** The browser controls the save location. ZIP entries preserve original bytes, including any sensitive values you included. Matching names masked on screen are also original in the ZIP. The selection uses the snapshot read on import. Reopen the folder to pick up subsequent edits. PublicPeek never changes originals.

ZIP uses relative paths, forward slashes, UTF-8 names, stored entries without compression, a fixed timestamp and no source permissions or comments. A single chosen root is omitted. Empty directories and filesystem metadata are absent. The reader blocks absolute paths, traversal, invalid segments, Windows device names, ambiguous normalized duplicates and file/directory conflicts. Extraction software and filesystem rules can vary.

AI text uses path headings, masked preview text and blank lines. Decoding removes an initial UTF-8 BOM and normalizes line endings. Text may be paged. The AI text view does not write to the clipboard. If you copy or share material yourself, the destination controls what happens next.

## Paste & Mask

You supply plain text by typing or pasting it. PublicPeek does not request clipboard reads. The dialog keeps the original in memory for editing, including while the preview is open. **Clear**, closing the dialog or reloading drops that state. This cannot guarantee erasure from browser memory, extensions or the operating system. Pasted text never becomes a project file, report, ZIP entry or URL parameter.

The limit is 64 KiB of UTF-8, 2,000 lines and 4,096 UTF-16 code units per line. Unsupported controls and excessive matches stop the preview. The app removes common terminal color codes and normalizes line breaks. It masks entire matching lines and may mask the whole excerpt for private keys, notes or wrapped values. It can miss arbitrary identifiers, split secrets and unfamiliar formats. Check the result even when no matches are reported.

Only **Copy preview** requests a clipboard write, after your confirmation. Editing resets approval. If a write fails, the app selects the preview for manual copying. The original may already be in clipboard history. A new copy does not clear that history or copies synchronized across devices. Use fictional input when trying the feature.

## What the browser cannot tell

PublicPeek rejects ambiguous path separators, including literal backslashes in individual file names. For files with whole-second timestamps, a browser can intermittently report a missing file after ZIP extraction. Only that missing-file error is retried, up to 24 total attempts on the same browser File object. The app never reopens a path. Failed or short reads discard the affected import. The same retry limit applies to report reads within the original ten-second deadline.

The app only sees entries the browser supplies. Directory handling, hidden files, symlinks and access restrictions vary. Work from a known folder and compare the manifest to your expectations. If relative paths are missing, the app shows a warning and uses base names. Avoid isolated files from Git internals or any folder whose provenance you cannot confirm.

Recognized `.git` segments and the `git~1` alias are locked out, including nested metadata. A selected Git metadata root is rejected. Its contents are never scanned or exported under those paths. Ordinary project files such as `.gitignore` are reviewable text. No ignore rules are evaluated. A renamed metadata file, a bare repository or a file without parent information may be indistinguishable from ordinary data.

**Git history not scanned.** The browser makes no inference about real tracked files, ignored files, commits, authors, remotes or repository visibility. Selection inside PublicPeek does not change Git. Reset cannot retract downloads, snapshots shared elsewhere or earlier commits.

## Reading a report

Only **Import JSON** or **Replace JSON** in the history viewer reads a report. The picker takes one file, up to 64 KiB. The viewer checks UTF-8, supported versions, fields, fixed text, types, bounds, counts and coverage before showing anything. It renders trusted wording. It never displays the selected name, arbitrary report strings, browser errors or raw JSON. Reset, replacement and closing an active read invalidate that read. The browser clears the picker and the temporary byte buffer. Decoded strings and browser-managed data may remain until reclaimed.

The accepted aggregate result stays in the tab after closing the dialog. Use **Reset report**, reset the project, open another project or reload to discard it. Selecting a replacement clears the old result even if the replacement fails. Canceling the system picker makes no change. The report is independent of the folder. There is no authenticity, freshness or repository check. It never enters the file tree, project worker, AI text, GitHub simulation or reviewed ZIP.

The distinction depends on how you open a file. If a report is stored inside a project and you select that project, the JSON is an ordinary project file and could be shared. Keep reports outside folders you plan to share. A redacted report can still reveal project size, identity patterns and unusual counts.

The standalone HTML bundles the same viewer with a synthetic project. External project pickers and drops are disabled. The only file picker is for a report. Neither build requires an account, a clipboard grant, a repository permission or access to a command shell. See [report scope and limits](docs/REPORTS.md).

## Separate local Git command

Only a direct run of the [history command](docs/HISTORY.md) reads Git metadata. It accepts an explicit local root and invokes the installed Git without a shell. It uses the original HEAD commit, its reachable parent commits and their trees. It does not read the index or inspect working files. It asks whether referenced file objects are locally available without requesting their bodies. It does not traverse submodules, run filters, search other refs, follow remotes or fetch missing objects.

Raw commit objects temporarily contain names, identities, signatures and messages. Only the original author and committer addresses and the structural headers needed for traversal are analyzed. Path bytes and address comparisons stay in process memory. File contents and message text are outside the check. The command prints aggregate counts, classifications, coverage and fixed diagnostics. It prints no project path, branch name, object ID, email, identity name, message, filename, raw Git error or file contents. No scanning report, cache or trace is written by the command.

Use a trusted Git executable and trusted, local, self-contained Git metadata. The command is not a sandbox for an untrusted Git directory. Avoid network mounts, redirected metadata, simultaneous repository changes and untrusted runtimes. System-level access records, process monitors, terminal scrollback, shell history and any redirected output remain under your control. Counts can themselves be identifying. Keep reports private unless reviewed.

The demonstration and test tools are separate. They write only fictional fixtures and local test artifacts. The demo creates and removes temporary Git repositories. Browser screenshots use synthetic projects and redacted examples. No real repository data belongs in review attachments.
