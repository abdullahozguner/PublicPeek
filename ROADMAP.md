# PublicPeek roadmap

## Now

[Paste & Mask](https://abdullahozguner.github.io/PublicPeek/#paste) is available on the live site and in builds from main. Next, [test one fictional error with five volunteers](docs/PASTE_PILOT.md) before extending the feature.

The [v0.3.0 release](CHANGELOG.md) brings together three independent tasks. Review the files in a local folder, compare a ZIP with masked text, and inspect a redacted report of earlier Git commits. The [live app](https://abdullahozguner.github.io/PublicPeek/) and [offline sample](docs/REPORTS.md#standalone-offline-trial) use the same fictional project.

## Areas to explore

- **Clearer review.** Test how easily someone can identify the original bytes in a ZIP, explain a mask and spot an incomplete Git report. Use fictional examples and compare histories with identical final trees.
- **Broader verification.** Check picker, local HTML, touch keyboard and download behavior on physical phones and in Safari on macOS. Cover screen readers alongside the existing keyboard and layout checks.
- **Reliable local handling.** Add regression fixtures for ambiguous paths, unusual encodings, hard-to-read files and partial Git history. Preserve the read-only command and explicit approval for original files.

These are areas for investigation without promised dates. Remote repository inspection, history rewriting, account access and publishing from the application remain outside the current scope.

See the [test matrix](docs/VALIDATION.md), [privacy model](PRIVACY.md) and [contribution guide](CONTRIBUTING.md).
