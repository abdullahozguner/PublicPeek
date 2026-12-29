# Contributing

Bug fixes, clearer examples, accessibility improvements and reproducible test cases are welcome. For a larger change, start with a [public issue](https://github.com/abdullahozguner/PublicPeek/issues/new/choose) to discuss the workflow and privacy implications. For possible vulnerabilities, follow [private reporting](SECURITY.md) before sharing details.

Fork the repository, create a focused branch and submit a pull request against `main`. Describe the user-visible difference, how you checked it and any remaining gaps. Use a GitHub noreply address if you want to keep your personal address out of commit metadata. By submitting a contribution, you agree to license it under the [MIT license](LICENSE). Preserve the licenses of any third-party material.

## Reproduce first

1. Use a fresh source directory, Node.js 24.12+, npm and Git 2.45+ with offline object reads. Follow the [quickstart](README.md#quickstart) and start with the fictional sample.
2. Reduce the problem to a synthetic fixture. Add a regression test showing the failure and preserve existing assertions. Keep changes focused on the reproduced behavior.
3. Use English for UI, code and documentation. Preserve keyboard access, both themes, narrow layouts, explicit approval of original bytes and the separation between reports and shared files.
4. Run the checks below. The browser suite needs a local browser. [Development](docs/DEVELOPMENT.md) explains alternate engines, PowerShell comparisons and screenshot capture.

```sh
npm run format:check
npm test
npm run build
npm run test:browser
npm run verify:package
```

## Review the change

- Inspect the production page and offline trial with networking disabled at the appropriate point. Compare actual downloaded paths and file bytes outside the app.
- Include only synthetic evidence. State which browser builds and devices ran and which checks remain outstanding. Keep generated folders, environment files, local logs and Git metadata out of source distributions.
- Review [privacy boundaries](PRIVACY.md), [security reporting](SECURITY.md) and [packaging](docs/HOSTING.md). Never request a user’s actual project to reproduce a bug.
- Keep selected inputs local. Avoid analytics, network calls, persistent storage or execution of project code. Exercise the failure path and make the limits of any check visible.
