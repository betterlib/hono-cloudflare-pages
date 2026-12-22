# hono-cloudflare-pages

Cloudflare Pages adapter for [Hono](https://hono.dev), continued for Hono v5.

Hono v5 removed the `hono/cloudflare-pages` adapter without a replacement. This package is the same adapter with the same API, published separately, so a Pages project can upgrade to Hono v5 by changing the import source.

## Install

```sh
npm install hono-cloudflare-pages
```

Hono is a peer dependency: `^4 || ^5 || >=6`. The package also works on Hono v4, so you can change the import first and upgrade Hono later.

## Migrate from `hono/cloudflare-pages`

Change the import source and nothing else:

```diff
- import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono/cloudflare-pages";
- import type { EventContext } from "hono/cloudflare-pages";
+ import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono-cloudflare-pages";
+ import type { EventContext } from "hono-cloudflare-pages";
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

`serveStatic()` serves files through the `ASSETS` binding and returns `c.notFound()` when no asset matches. See the [Cloudflare Pages advanced mode documentation](https://developers.cloudflare.com/pages/functions/advanced-mode/) for the `_worker.js` setup.

### Client IP with `getConnInfo`

```ts
import { getConnInfo } from "hono-cloudflare-pages";

app.get("/api/ip", (c) => {
  const info = getConnInfo(c);
  return c.text(`Your IP: ${info.remote.address}`);
});
```

The address comes from the `cf-connecting-ip` header. The returned value is assignable to the `GetConnInfo` type from `hono/conninfo`, which exists in Hono 4.4.0 and later.

## Compatibility

| Hono version | Supported |
| --- | --- |
| 4.0.0 to latest 4.x | Yes |
| 5.0.0 to latest 5.x | Yes |
| 6.x and later | Allowed by the peer range, but not tested yet |

CI runs the unit tests, the type checks (including consumer-side type usage), and the `wrangler pages dev` end-to-end tests against Hono 4.0.0, the latest 4.x, 5.0.0, and the latest 5.x. The unit tests and type checks also run against 4.12.22.

Some behavior and types depend on the Hono version:

- Before 4.12.23, `hono` exports `Context` only as a type, so `handleMiddleware` cannot construct it directly. On those versions it uses a temporary Hono app to create the context. The middleware, `next()`, and error handling run through the same code either way, and the same unit tests cover both cases.
- A middleware that neither calls `next()` nor returns a response gives an empty 200 response with the headers it set. This is the same on every Hono version, although Hono's own default was a 404 before 4.8.0.
- Inside `handleMiddleware`, the matched route is always `/*`, because a Pages `_middleware` function has no Hono routes. `c.req.routePath` returns `/*` on Hono v4 and is `undefined` on Hono v5, which removed the property. `routePath(c)` from `hono/route` returns `/*` on Hono 4.8.0 and later, including v5.
- `hono/conninfo` does not exist before 4.4.0, so this package defines the type of `getConnInfo` itself, with the same structure as `GetConnInfo`.
- `c.executionCtx.props` is an empty object with `handle` and `undefined` with `handleMiddleware`, as in the original adapter. Early 4.x versions do not have `props` in the `ExecutionContext` type.

In Node.js, for example in tests, the package needs version 20 or later. Hono v5 itself needs 22.12.0 or later.

## API

- `handle(app)`: turns a Hono app into a Pages function (`onRequest`).
- `handleMiddleware(middleware)`: turns a Hono middleware into a Pages `_middleware` function, with the Pages event context available as `c.env.eventContext`.
- `serveStatic()`: middleware for advanced mode that serves the `ASSETS` binding.
- `getConnInfo(c)`: returns the connection information of the request. Only the client IP is available, from the `cf-connecting-ip` header.
- `EventContext` (type): the Cloudflare Pages event context passed to Pages functions.

## Development

```sh
npm install
npm run ci && npm run typecheck && npm run test && npm run build && npm run test:e2e
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full guide.

## License

MIT. See [LICENSE](./LICENSE). The adapter code is derived from Hono's `src/adapter/cloudflare-pages` (MIT); the original notice is in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
