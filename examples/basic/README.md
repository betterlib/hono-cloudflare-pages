# Basic example

A small Cloudflare Pages project that uses `hono-cloudflare-pages` with Hono v5.

| File | What it shows |
| --- | --- |
| `functions/api/[[route]].ts` | A Hono app served with `handle`, and the client IP with `getConnInfo` |
| `functions/_middleware.ts` | A Hono middleware that runs on every request, with `handleMiddleware` |
| `public/index.html` | A static asset that Pages serves without any code |

## Run it

You need Node.js 22.12.0 or later. A Cloudflare account is not required.

```sh
cd examples/basic
npm install
npm run dev
```

Then, in another terminal, request the page and the API:

```sh
curl -i http://localhost:8788/
curl -i http://localhost:8788/api/hello
curl -i http://localhost:8788/api/ip
```

`/api/hello` returns `{"hello":"world","user":"Joe"}`. The middleware sets `user`, and it also adds the `x-middleware: ran` header to every response, including the static page.

For a single `_worker.js` instead of `functions/`, see [advanced mode with `serveStatic`](../../README.md#advanced-mode-with-servestatic).

## Use the local build

To try changes to the package itself, build and pack it from the repository root, then install the tarball here:

```sh
npm install
npm run build
npm pack --pack-destination examples/basic
cd examples/basic
npm install --no-save ./hono-cloudflare-pages-1.0.0.tgz
npm run dev
```

Use the file name that `npm pack` prints if the version is different. Install the tarball rather than the directory (`npm install ../..`): a linked directory loads a second copy of Hono from the repository root.
