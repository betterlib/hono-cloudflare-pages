---
name: hono-cloudflare-pages-migrate
description: Migrate a Hono app on Cloudflare Pages from the removed hono/cloudflare-pages adapter (Hono v4) to the hono-cloudflare-pages package, which is required on Hono v5. Use when upgrading Hono to v5 in a Pages project, when imports from hono/cloudflare-pages fail to resolve, or when setting up handle, handleMiddleware, serveStatic, or getConnInfo for Cloudflare Pages. Do not use for Cloudflare Workers (use hono/cloudflare-workers or the app fetch handler directly) or for other Hono adapters.
---

# hono-cloudflare-pages-migrate

`hono-cloudflare-pages` is the Cloudflare Pages adapter that Hono removed in v5, published as a separate package with the same API. Migration is an import change.

## When to use

- A project imports `handle`, `handleMiddleware`, `serveStatic`, `getConnInfo`, or the `EventContext` type from `hono/cloudflare-pages` and is upgrading to Hono v5, where that entry point no longer exists.
- A new Cloudflare Pages project uses Hono v5 (or v4) and needs Functions routing, `_middleware`, advanced mode static assets, or the client IP.

## Instructions

1. Install the package next to Hono: `npm install hono-cloudflare-pages`. The peer range is `hono ^4 || ^5 || >=6`, so it can be installed before upgrading Hono and the import can be changed first.
2. Replace the import source and nothing else:

   ```ts
   // Before (Hono v4 only)
   import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono/cloudflare-pages";
   import type { EventContext } from "hono/cloudflare-pages";

   // After
   import { handle, handleMiddleware, serveStatic, getConnInfo } from "hono-cloudflare-pages";
   import type { EventContext } from "hono-cloudflare-pages";
   ```

3. Keep the existing shapes:
   - Functions routing: `export const onRequest = handle(app)` in a `functions/` file.
   - Middleware: `export const onRequest = handleMiddleware(async (c, next) => { ... })` in `functions/_middleware.ts`. The Pages event context is available as `c.env.eventContext`, including `c.env.eventContext.data` for passing data to later functions.
   - Advanced mode: in `_worker.js`, register `app.use(serveStatic())` for the `ASSETS` binding and `export default app`.
   - Client IP: `getConnInfo(c).remote.address` inside a route handler.
4. Verify with the project's checks, then run the site locally with `wrangler pages dev <output-dir>` and request a function route, a static asset, and a route that reads `getConnInfo(c)`.
5. Do not add a `hono/cloudflare-pages` shim or path alias; the package is a drop-in replacement and aliases hide the migration.
