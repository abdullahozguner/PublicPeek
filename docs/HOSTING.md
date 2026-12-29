# Static hosting

The [public app](https://abdullahozguner.github.io/PublicPeek/) runs on GitHub Pages under `/PublicPeek/`. It opens the real review workspace. The browser handles selected files and reports locally. There is no processing endpoint, account system, analytics script or runtime key.

## Build and verify

Start with the [quickstart](../README.md#quickstart). After installing the pinned dependencies, run these checks in a clean source directory.

```sh
npm run build
npm run build:offline
npm run verify:package
npm run test:browser
```

Use `npm run preview` on [localhost:4173](http://localhost:4173/) and stop it with Ctrl+C. Keep development and preview servers on loopback.

| File in `dist/` | Purpose |
| --- | --- |
| `index.html` | App document, data-URI icon, resource policy and link metadata |
| `assets/index-*.js` | One hashed module with a local worker |
| `assets/index-*.css` | One hashed stylesheet with both fonts |
| `THIRD-PARTY-NOTICES.txt` | Project license and notices for bundled dependencies |
| `social-preview.png` | 1280 × 640 preview for link unfurling. The application does not request it at startup. |

The [v0.3.0 static ZIP](https://github.com/abdullahozguner/PublicPeek/releases/download/v0.3.0/PublicPeek-v0.3.0-static.zip) contains these five files. Check the archive against `SHA256SUMS.txt` on the [release page](https://github.com/abdullahozguner/PublicPeek/releases/tag/v0.3.0) before extracting it. Serve only the extracted directory from a trusted static server. A local copy with Python 3 can use `python -m http.server 4174 --bind 127.0.0.1` inside that directory. Open [the local site](http://127.0.0.1:4174/) and stop with Ctrl+C. The [standalone sample](REPORTS.md#standalone-offline-trial) opens directly from disk and has different capabilities.

## Serving the site

1. Keep source code, development dependencies, reports, logs, offline samples, repository metadata and downloads outside the document root. On GitHub Pages the publishing source is the root of the `gh-pages` branch with an empty `.nojekyll` marker. The application requires no custom Actions workflow.
2. Serve over HTTPS from a trusted origin or use loopback for local use. Avoid script injection, analytics, HTML rewriting, directory listings and third-party assets. An existing service worker or other content on the same origin can affect what the browser loads. See [host privacy](../PRIVACY.md).
3. Keep casing and paths. Serve `index.html` at `/` or at a directory ending in a slash. Both script and stylesheet use `./assets/`. Redirect a bare directory to its slash form. Missing assets should return 404. There are no client-side routes requiring HTML fallback.
4. Use the correct MIME types for HTML, JavaScript, CSS, plain text and PNG. Deploy all five files together. Revalidate the HTML on subsequent visits and retain the previous build for rollback. On a different domain, update the canonical and social URLs in `index.html` and the package homepage before rebuilding.
5. Compare the served responses with your verified build. Check both directory mounts in [the browser suite](DEVELOPMENT.md). Expect one document, one module and one stylesheet on initial load. Disconnect, try a synthetic folder, import and replace a report, compare a reviewed ZIP with the originals and reset.

## Response headers

The HTML includes the resource policy. Where the host allows custom headers, use the following values as in the [preview configuration](../vite.config.ts). Framing protection needs a response header. Do not assume that a static provider supplies all preview headers.

```http
Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src data:; img-src data:; worker-src blob:; connect-src 'none'; frame-ancestors 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
```
