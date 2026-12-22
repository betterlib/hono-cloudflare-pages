# Changelog

All notable changes to this project are documented here. This file is generated from commit messages by [git-cliff](https://git-cliff.org) when the `release` workflow runs.

## [1.0.0](https://github.com/betterlib/hono-cloudflare-pages/releases/tag/v1.0.0) - 2026-12-22

### Features

- Port the Cloudflare Pages adapter from Hono v4
- **skills:** Add the hono-cloudflare-pages migration skill

### Bug fixes

- **handleMiddleware:** Pass path and notFound handler to Context
- **serveStatic:** Explain the missing ASSETS binding
- **handler:** Give middleware contexts a matched catch-all route (#11)
- **handler:** Make EventContext compatible with @cloudflare/workers-types (#12)
- Drop the engines range that Hono v4 users do not need (#14)
- Lower engines.node to >=20 for Hono v4 users (#15)
- **handler:** Return an empty 200 when middleware gives no response (#18)
- **handler:** Run middleware for every request on older Hono versions (#22)

### Documentation

- Add README, contributing guide and templates
- Clarify version-dependent context behavior
- Add a runnable example project (#17)
- Correct how props reaches the execution context (#20)
- Improve wording and make the migration diff easier to read (#21)

[1.0.0]: https://github.com/betterlib/hono-cloudflare-pages/releases/tag/v1.0.0

