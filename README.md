# hono-cloudflare-pages

Cloudflare Pages adapter for [Hono](https://hono.dev), continued for Hono v5.

Hono v5 removed the `hono/cloudflare-pages` adapter without a replacement. This package is that adapter, published separately with the same API, so a Pages project can upgrade to Hono v5 by changing one import.

## Install

```sh
npm install hono-cloudflare-pages
```

Hono is a peer dependency: `^4 || ^5 || >=6`. The package works on Hono v4 as well, so you can switch the import first and upgrade Hono afterwards.

## Migrate from `hono/cloudflare-pages`

Change the import source and nothing else:

```diff
-import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono/cloudflare-pages";
-import type { EventContext } from "hono/cloudflare-pages";
+import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono-cloudflare-pages";
+import type { EventContext } from "hono-cloudflare-pages";
```

## Usage

[examples/basic](https://github.com/betterlib/hono-cloudflare-pages/tree/main/examples/basic) is a small project you can run locally with `wrangler pages dev`.

### Functions routing with `handle`

```ts
// functions/api/[[route]].ts
import { Hono } from "hono";
import { handle } from "hono-cloudflare-pages";

const app = new Hono();

app.get("/api/hello", (c) => c.json({ hello: "world" }));

export const onRequest = handle(app);
```

Bindings from the Pages project are available as `c.env`, and the Pages event context is added as `c.env.eventContext`.

### Middleware with `handleMiddleware`

```ts
// functions/_middleware.ts
import { handleMiddleware } from "hono-cloudflare-pages";

export const onRequest = handleMiddleware(async (c, next) => {
  c.env.eventContext.data.user = "Joe";
  await next();
  c.res.headers.set("x-middleware", "ran");
});
```

Calling `next()` runs the next Pages function (or serves the static asset) and puts its response in `c.res`. Errors thrown by `next()` are available as `c.error`, as in the original adapter.

### Advanced mode with `serveStatic`

```ts
// _worker.js in the output directory
import { Hono } from "hono";
import { serveStatic } from "hono-cloudflare-pages";

const app = new Hono();

app.get("/api/hello", (c) => c.json({ hello: "world" }));
app.use(serveStatic());

export default app;
```

`serveStatic()` serves files through the `ASSETS` binding and falls through to `c.notFound()` when no asset matches. See the [Cloudflare Pages advanced mode documentation](https://developers.cloudflare.com/pages/functions/advanced-mode/) for the `_worker.js` setup.

### Client IP with `getConnInfo`

```ts
import { getConnInfo } from "hono-cloudflare-pages";

app.get("/api/ip", (c) => {
  const info = getConnInfo(c);
  return c.text(`Your IP: ${info.remote.address}`);
});
```

The address comes from the `cf-connecting-ip` header. The returned value is assignable to the `GetConnInfo` type from `hono/conninfo` where that entry point exists (Hono 4.4.0 and later).

## Compatibility

| Hono version | Supported |
| --- | --- |
| 4.0.0 to latest 4.x | Yes |
| 5.0.0 to latest 5.x | Yes |
| 6.x and later | Declared in the peer range; not tested yet |

CI runs the unit tests, the type checks (including consumer-side type usage), and the `wrangler pages dev` end-to-end tests against Hono 4.0.0, the latest 4.x, 5.0.0, and the latest 5.x.

The 4.0.0 floor is deliberate and verified, not just declared:

- `Context` was only exported as a type from the `hono` entry point until 4.12.23, so there is no constructor to import on older 4.x versions. On those versions `handleMiddleware` lets a throwaway Hono app create the context instead. The middleware itself, including its `next()` handling and error propagation, runs through the same `runMiddleware` code in both cases, and the same unit tests cover both paths. Small differences that come from Hono's own `Context` implementation remain version dependent: for example, a middleware that neither calls `next()` nor returns a response produces an empty 200 response on newer Hono versions and a 404 on older 4.x versions, matching what those Hono versions do with an unfinished context.
- Inside `handleMiddleware` the matched route is always the catch-all `/*`, because a Pages `_middleware` function has no Hono route table. `c.req.routePath` returns `/*` on every 4.x version. Hono v5 removed that property, so it is `undefined` there, as in any Hono v5 app. `routePath(c)` from `hono/route` (Hono 4.8.0 and later) returns `/*` on both v4 and v5.
- `engines.node` is `>=20`, lower than the 22.12.0 that Hono v5 needs. The package runs on Cloudflare Pages, so this only matters when you load it in Node.js, for example in tests. Hono v4 users on Node.js 20 get no `EBADENGINE` warning from this package, and Hono v5 declares its own higher requirement.
- The `hono/conninfo` entry point only exists from 4.4.0, so `getConnInfo` uses a structurally identical type defined in this package instead of importing `GetConnInfo`.
- `ExecutionContext.props` joined the types in a later 4.x release. `handle` always passes an empty `props` object at runtime. In `handleMiddleware`, `c.executionCtx` is the Pages event context, which has no `props`, so `c.executionCtx.props` is `undefined`. Whether `c.executionCtx.props` is typed depends on your Hono version. All of this is the same as in the built-in adapter.

## API

- `handle(app)`: turns a Hono app into a Pages function (`onRequest`).
- `handleMiddleware(middleware)`: turns a Hono middleware into a Pages `_middleware` function, with `c.env.eventContext` bound.
- `serveStatic()`: middleware for advanced mode that serves the `ASSETS` binding.
- `getConnInfo(c)`: connection information for the request, currently the client IP from `cf-connecting-ip`.
- `EventContext` (type): the Cloudflare Pages event context passed to Pages functions.

## Development

```sh
npm install
npm run ci && npm run typecheck && npm run test && npm run build && npm run test:e2e
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full guide.

## License

MIT. See [LICENSE](./LICENSE). The adapter code is derived from Hono's `src/adapter/cloudflare-pages` (MIT); the original notice is in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
