# Check a local branch before sharing

Deleting a configuration file and switching to a private commit address can leave the earlier name and address in history. PublicPeek checks for both without printing them. It cannot establish what a remote host actually exposes.

## Run the command

Use [Node.js 24.12 or newer](https://nodejs.org/download/release/v24.24.0/docs/api/typescript.html) with built-in TypeScript support and [Git 2.45 or newer](https://git-scm.com/docs/git/2.45.0.html) with `--no-lazy-fetch`, `show-ref --exists` and `cat-file --batch-command`. An unsupported Git build stops the check. The [tested combinations](VALIDATION.md) include Git 2.45.2 on Linux and Git for Windows 2.55.0. Run these examples from the PublicPeek project directory. No package installation or network access is required for the command or demo.

```sh
node scripts/history-demo.ts
node scripts/history-demo.ts --json
node history/cli.ts --help
node history/cli.ts "../my-project"
node history/cli.ts --json "../my-project"
node history/cli.ts --max-commits 100 "../my-project"
```

Substitute a trusted local repository root. Quote paths containing spaces. Use `--` before a path beginning with a dash. Supply exactly one directory. A missing path, arbitrary revision or URL is rejected. The command never searches a parent folder. A standard checkout with a local Git directory and a self-contained bare repository are supported. A linked checkout, gitfile, alternate object store, configuration include or redirected worktree is refused. Use a trusted local filesystem. Network mounts and hostile Git metadata are outside the trust boundary.

The only output is a redacted report on standard output. Direct invocation avoids package-runner echoes of your arguments. Any shell redirection creates a file at your request. Keep even aggregate reports private until reviewed.

## Read the result

1. **Check coverage first.** An incomplete result can have zero matches. Treat its counts as observations from a partial check. Unknown values are printed as `unknown` and use JSON `null` for unavailable counts.
2. **Read Current HEAD.** This is the committed snapshot. Tracked files include regular files and symlinks. Submodule links are counted separately. Sensitive paths include matching file and submodule names and matches in their enclosing directory components. Both original identity fields are classified.
3. **Read History including HEAD.** The first table counts one author entry and one committer entry per examined commit. A person appearing in both roles contributes to both rows. The second table counts distinct address strings across both roles and distinct sensitive paths across all examined snapshots.
4. **Read Absent from HEAD.** For addresses, a value must be absent from both current identity fields. For paths, the same byte sequence must be absent from the current tracked names. A rename can leave the old path visible to a recipient. Seeing the same path in many commits adds only one distinct path. These counts do not identify people or establish that an address also appears in file contents.
5. **Decide what to share.** Inspect the relevant history privately before distributing it. If only the current files are needed, review the original ZIP selection separately. A ZIP from the browser does not remove anything from Git history.

The noreply class recognizes the exact `users.noreply.github.com` domain, including the older and ID-based [GitHub noreply formats](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference), and the GitHub web committer's noreply mailbox. Classification is case-insensitive. Distinctness uses exact original bytes, including case. A matching pattern cannot verify ownership or anonymity. Other addresses may be aliases or shared team addresses. Unclassifiable fields make coverage incomplete.

## Synthetic example

The demo creates two temporary repositories, checks each stage and verifies that the two final Git trees have the same object ID. Both end with the same ten files. It removes the temporary repositories on exit.

| Observation | Before deletion | After deletion | Noreply control |
| --- | ---: | ---: | ---: |
| Commits examined | 1 | 2 | 2 |
| Tracked files at HEAD | 11 | 10 | 10 |
| Sensitive paths at HEAD | 1 | 0 | 0 |
| Author entries with other addresses | 1 | 1 | 0 |
| Committer entries with other addresses | 1 | 1 | 0 |
| Other addresses absent from HEAD | 0 | 1 | 0 |
| Sensitive paths absent from HEAD | 0 | 1 | 0 |

The two earlier roles used one fictional address. The after-deletion result still contains one distinct older address and one earlier sensitive path. The browser can inspect the same ten current files without learning either fact.

## JSON contract

To view a result locally, open **View Git history report** in the browser app and select **Import JSON**. Choose the output of `node history/cli.ts --json`, saved as UTF-8 outside the project. The [viewer guide](REPORTS.md) covers supported versions, replacement and incomplete checks. It does not accept the multi-report demonstration wrapper.

`--json` emits one UTF-8 object. Check `schemaVersion` and `status` before reading counts. The demo wraps three reports under `before`, `after` and `control`.

| Field | Meaning in schema 1 |
| --- | --- |
| `version`, `schemaVersion` | Tool version string and integer report format version. |
| `status`, `issues` | Coverage state and a list of stable diagnostic codes with English messages. No raw command errors. |
| `scope`, `head`, `shallow` | Local history description, `branch`, `detached`, `unborn` or `unknown`, and a Boolean or `null`. |
| `commitsExamined` | Distinct commit headers successfully examined, including the tip. A tree check can fail after reading a header. |
| `current` | `trackedFiles`, `submoduleLinks`, `sensitivePaths`, `author` and `committer`. Null when the tip is unavailable. |
| `historyIncludingHead` | Each role has `githubNoreply`, `other` and `unknown` counters. The whole object is null if no commit was examined. |
| Distinct totals | `distinctOtherAddresses`, `distinctGithubNoreplyAddresses`, `distinctSensitivePaths`. |
| Historical differences | `otherAddressesAbsentFromHead`, `githubNoreplyAddressesAbsentFromHead`, `sensitivePathsAbsentFromHead`. A missing comparison baseline gives null. |
| `limits`, `excluded`, `cautions` | Effective numeric bounds, out-of-scope data and interpretation notes. |

| Process exit | Status | Interpretation |
| ---: | --- | --- |
| 0 | `complete` | Traversal finished within the declared scope. Findings are possible. |
| 0 | `empty` | Unborn HEAD. No commit or file count is inferred from an index. |
| 1 | `error` | Invalid request, missing or unsupported Git, unsupported layout or unavailable starting context. |
| 2 | `incomplete` | Shallow history, missing object, malformed data, unknown identity, changed tip, budget or read failure. Do not rely on absence of findings. |

## Limits and implementation

The command resolves the [exact HEAD ref](https://git-scm.com/docs/git-show-ref) and checks the tip and shallow boundary again at the end of a normal traversal. Detached HEAD starts at its own commit. Every reachable original parent is visited once, breadth first, including merged histories. No branch or tag is used as an additional starting point. The shallow marker always triggers an incomplete report, even when an excluded parent object happens to be local.

[Git batch object access](https://git-scm.com/docs/git-cat-file) supplies size-framed commits and trees. The reader verifies the object type, size and object ID. It skips the message and signed continuations, ignores mailmap rewrites, replacement refs and grafts, and preserves raw tree name boundaries. The same tree at a different prefix is checked again. Name matching uses the [browser's sensitive filename rule](../src/sensitive.ts) on whole paths. The command does not apply the browser's content, note or credential rules. It checks availability of file objects using metadata only. It does not follow symlinks or enter submodules.

| Bound | Effective limit |
| --- | --- |
| Distinct commit attempts | 10,000. Lower this with `--max-commits N`. An exact fit succeeds if nothing more remains. |
| Entries in visited trees | 500,000, including directories. Repeated tree and prefix pairs are skipped. |
| Commit or tree object, configuration file or shallow marker | 8 MiB each |
| Commit and tree bytes read | 128 MiB in total |
| Path | 4,096 bytes per path, 64 MiB across examined entries, 128 nested directories |
| Scan time | 60 seconds, including Git calls. OS-level stalls can delay termination. |

Git runs without a shell, with a restricted environment, disabled optional locks, hooks and filesystem monitoring, and [lazy fetching and transports disabled](https://git-scm.com/docs/git). These restrictions are process-local. No Git configuration file is edited. Use a maintained Git installation and trusted repository administration files. Do not run this command on a downloaded, untrusted Git directory.

Staged, unstaged and untracked files, ignore status, commits outside HEAD ancestry, reflogs, stashes, message text, file contents, hosting permissions and real GitHub visibility are outside this check. See [privacy boundaries](../PRIVACY.md) and [verification](VALIDATION.md).
