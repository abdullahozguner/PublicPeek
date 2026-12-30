# Reading a Git history report

Open **View Git history report** in the sharing comparison. The same action is available after **Reset**, even with no project selected. PublicPeek shows an example immediately. The viewer reads a report. It never runs Git or looks up GitHub.

## Compare two histories

The examples come from the [original M2.1 demo](m2.1/demo.json) and the [one-commit output](m2.1/limited.json). They describe fictional Git repositories with identical final trees. They are separate from the browser’s orbit-web sample and from any folder you select.

| Example | Examined | Tracked files at HEAD | Earlier other emails | Earlier sensitive paths | What happened |
| --- | ---: | ---: | ---: | ---: | --- |
| After deletion | 2 | 10 | 1 | 1 | The first commit used an older address and included a configuration file. A later deletion removed the name from the final tree. |
| Control | 2 | 10 | 0 | 0 | Both commits used the same GitHub noreply address. No sensitive names matched. |
| Limited scan | 1 | 10 | 0 observed | 0 observed | **History check incomplete.** The limit stopped the first history at HEAD. It missed both earlier details. |

**HEAD** is the latest commit the command started from. **Current HEAD** describes that commit at scan time. **Earlier only** counts distinct values seen in earlier commits and absent at HEAD. **Total seen** includes HEAD. It counts an address once even when the same address was used for both author and committer or appeared in many commits. An address at HEAD that also appeared earlier stays in the current column.

Open **Commit roles and coverage** to see author and committer occurrences separately. For example, in the control each role records two GitHub noreply occurrences, yet the total is one distinct address. Other email addresses can belong to people, teams or bots. GitHub noreply can still identify an account. Sensitive paths are matches on names, independent of file contents.

## Import a single report

1. Try the [redacted after-deletion example](examples/after.json). To create a report yourself, read the [command guide](HISTORY.md) first. Use a trusted local repository and a new UTF-8 output file outside any project you might share.
2. From the PublicPeek source directory run the command below in a shell that writes UTF-8. Replace both example paths. Redirection can overwrite an existing file.
3. Choose **Import JSON** and select the file. Use **Replace JSON** for another report. Canceling the system picker leaves the current view intact. Selecting a replacement immediately discards the previous result. Invalid, oversized, unreadable or timed-out replacements show no counts.
4. Use **Reset report** to return to the examples while preserving the file selection. After a failed import, choose **View examples**. Close with the × button or Escape. Closing keeps a finished report in memory and cancels a pending read. Project reset, opening a replacement project or reloading discards the report.

```sh
node history/cli.ts --json "../my-project" > ../report.json
```

The picker accepts one UTF-8 JSON object up to 64 KiB from schema 1 of CLI v0.2.1, v0.2.2, v0.3.0-rc.1, v0.3.0 or v0.4.0. Unknown versions are rejected. An initial UTF-8 byte order mark is accepted. The demo command returns a wrapper around multiple reports and cannot be imported as one file. Use the CLI’s individual JSON output without editing or translating its fields. The viewer checks consistency and never authenticates the producer, repository, date or accuracy of a report. An imported result may be outdated or unrelated to the selected project.

## Understand the limits

Read the status before using any number. A partial report can show zero, unknown values or no counts at all. **Unknown** means the comparison could not be established. If the tip’s identity or tree could not be read, the viewer cannot divide the corresponding totals between current and earlier commits. Check each reason and review a stable, complete local copy before drawing conclusions.

An empty branch has no current commit. An unavailable check gives no evidence about history. A complete check covers only local HEAD and reachable parents, including merges. It excludes working changes, staged changes, other starting refs, messages, file contents, submodule history and remotes. It cannot establish safety or GitHub visibility.

The browser keeps the report separate from the project tree, masked text, GitHub simulation and ZIP. If you save a report inside a folder and import the folder itself, that file can be shared like any other file. Review the [privacy limits](../PRIVACY.md).

## Standalone offline trial

For the current examples below, run `npm run build` and `npm run build:offline` after [installing the dependencies](../README.md#quickstart). Open `offline/PublicPeek.html`. The four example JSON files are in the same directory.

For the earlier v0.3.0 viewer, use the matching JSON files included in its archive. That viewer rejects the v0.4.0 examples linked below. Extract the [offline sample ZIP](https://github.com/abdullahozguner/PublicPeek/releases/download/v0.3.0/PublicPeek-v0.3.0-offline.zip) and open **PublicPeek.html** in a browser that runs local JavaScript. No network, installation, server or Git is needed after extraction. A document viewer or archive preview may show only a blank page. Try the supplied synthetic examples first.

- Switch among the three histories and open the coverage details.
- Import [before.json](examples/before.json), replace it with [after.json](examples/after.json), then compare [control.json](examples/control.json) and [limited.json](examples/limited.json). These four files are individual CLI outputs. The first one precedes the deletion and has 11 tracked files. The remaining three have ten.
- Select the HTML itself with an all-files filter if available to see an oversized input rejected. Alternatively, choose a synthetic JSON object containing only `{}` to see the format error. Return to the examples.
- Close the viewer to try the built-in project, the theme control and reviewed ZIP export. External project selection and drops are disabled in this trial. Use **View Git history report** to reopen the viewer or **Reset** to clear the session.

The [incomplete report](media/mobile-history.png) illustrates the warning on a narrow screen. Phone-size tests use emulation. An independent trial on a physical phone is still pending.
