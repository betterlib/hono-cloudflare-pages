# Contributing

Thanks for your interest in improving hono-cloudflare-pages! This guide gets you set up and explains how the project is put together. If anything here is unclear, please open an issue and ask. To report a security problem, follow [SECURITY.md](./SECURITY.md) instead of opening an issue.

## Getting set up

Develop on Node.js 22.12.0 or later, which the development tools and Hono v5 need. The published package declares `>=20` in `engines`, because it runs on Cloudflare Pages and Hono v4 users may still be on Node.js 20. `.nvmrc` pins the 22 line, so fnm (with `--use-on-cd`) or nvm switch to it automatically. Config files are plain JavaScript so they run on Node.js 22 without a TypeScript loader. Then install the dependencies:

```sh
npm install
```

`npm install` also installs the Git hooks (simple-git-hooks): `pre-commit` formats and lints the staged files with lint-staged, and `commit-msg` checks the message with commitlint. Commit the lockfile (`package-lock.json`).

On npm 11, npm runs install scripts only for the packages listed in `allowScripts` in `package.json` (currently `esbuild` and `workerd`, which check their platform binaries). If `npm install` reports a new package with an install script, review it before adding it with `npm approve-scripts <package>`, and keep the entry name-only so version bumps do not drop it.

Dependabot opens weekly update pull requests for npm packages and GitHub Actions. The `dependabot-auto-merge` workflow enables auto-merge for minor and patch updates of dev dependencies, and GitHub merges them once the required checks pass. Updates of `hono`, GitHub Actions, and major versions are merged by hand. Major updates of `hono`, `typescript`, and `@types/node` are ignored on purpose and made by hand: a new Hono major needs the compat matrix checked first, TypeScript stays on 6.x while typescript-eslint does not support 7.x, and `@types/node` follows the lowest Node.js line used for development.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Bundle ESM + type declarations with tsdown |
| `npm run test` | Run the unit tests once with vitest (`npm run test:watch` to keep them running) |
| `npm run test:e2e` | Build, then serve `test/fixtures/*` with `wrangler pages dev` and check the responses |
| `npm run test:dist` | Run the built package with the Node.js test runner. CI does this on Node.js 20 with Hono v4. Run `npm run build` first. |
| `npm run check:skills` | Validate the skills in `skills/` (frontmatter and the required sections) |
| `npm run check:package` | Check the built package with publint and Are the Types Wrong (`exports`, `types`, ESM-only resolution). Run `npm run build` first. |
| `npm run test:coverage` | Run the unit tests with a coverage report |
| `npm run typecheck` | Type-check with `tsc --noEmit`, including the consumer-side types in `test/types`. `test/types/workers-types` has its own tsconfig, because the globals from `@cloudflare/workers-types` conflict with `@types/node`. |
| `npm run format` | Format the code, writing the fixes (Prettier) |
| `npm run format:check` | Check formatting without writing (Prettier) |
| `npm run lint` | Lint the code without writing fixes (ESLint) |
| `npm run lint:fix` | Lint the code, writing the fixes (ESLint) |
| `npm run check` | Format and lint, writing the fixes (Prettier + ESLint) |
| `npm run ci` | The same checks without writing (what CI runs) |

Before opening a pull request, make sure the full set passes:

```sh
npm run ci && npm run typecheck && npm run test && npm run build && npm run test:e2e
```

## Compatibility

The peer range is `hono ^4 || ^5 || >=6`, and the oldest tested version is 4.0.0. CI runs type checking, the unit tests, and the end-to-end tests against Hono 4.0.0, the latest 4.x, 5.0.0, and the latest 5.x. Type checking and the unit tests also run against 4.12.22, the last version that needs the `Context` workaround below. To reproduce a compat job locally, swap the installed Hono without saving it (add `npm run test:e2e` for an e2e job):

```sh
npm install --no-save --ignore-scripts hono@4.0.0
npm run typecheck && npm run test
```

The implementation works around two version differences, and the 4.0.0 job covers both:

- `Context` is only a type export from `hono` before 4.12.23, so `handleMiddleware` uses a temporary Hono app to create the context on those versions.
- `hono/conninfo` only exists from 4.4.0, so `getConnInfo` uses its own type with the same structure as `GetConnInfo`.

Do not raise the oldest supported version or narrow the peer range without checking the affected versions the same way.

## Conventions

- **Formatting is Prettier** (`.prettierrc.json`) and **linting is ESLint** (`eslint.config.js`, `typescript-eslint`'s recommended rules, with `eslint-config-prettier` disabling any ESLint rule that would conflict with Prettier's formatting). The `pre-commit` hook runs both on staged files.
- **Unit tests live next to the code** as `*.test.ts`. End-to-end tests live in `test/e2e`, the sites they serve in `test/fixtures`, and consumer-side type usage in `test/types`.
- **`examples/basic` is for users**, not a test fixture. CI does not run it, so follow its README once when you change the API it uses.
- **Comments and docs are in English** and kept brief. Do not break a sentence across lines; wrap only at paragraph, list item, heading, or code block boundaries.
- **Type-only imports use `import type`** (`verbatimModuleSyntax` is on).
- **Keep the public API identical to the removed adapter**: `handle`, `handleMiddleware`, `serveStatic`, `getConnInfo`, and the `EventContext` type, with the same signatures. Derived code keeps its notice in `THIRD_PARTY_NOTICES.md`.

## Branches

`main` is always releasable, and every change reaches it through a pull request.

Create a short-lived branch from the latest `main`, named `<type>/<short-kebab-description>`, where `<type>` is one of the commit types below:

```text
feat/conninfo-port
fix/middleware-error
docs/readme-usage
```

Keep your branch up to date by rebasing onto `main` rather than merging `main` into it. Branches are deleted after they are merged.

`release/<major>.x` branches (for example `release/1.x`) are created only when an older release line needs fixes after a new major ships. CI runs on them the same way as on `main`.

## Commit messages

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/), checked by commitlint (`commitlint.config.js`, based on `@commitlint/config-conventional`) in the `commit-msg` hook and on pull request titles in CI:

```text
<type>(<optional scope>): <summary>

<optional body: what changed and why>

<optional footer, e.g. BREAKING CHANGE: ... or Closes #12>
```

| Type | Use for |
| --- | --- |
| `feat` | A new user-facing feature or option |
| `fix` | A bug fix |
| `docs` | Documentation only (README, comments) |
| `style` | Formatting that does not change behavior |
| `test` | Adding or fixing tests and fixtures |
| `refactor` | A code change that neither fixes a bug nor adds a feature |
| `perf` | A performance improvement |
| `build` | Build setup, packaging, or dependencies |
| `ci` | GitHub Actions workflows |
| `chore` | Maintenance that fits nothing above (tooling config, agent skills) |
| `revert` | Reverting an earlier commit |

Scopes are optional. The known ones are `handler`, `conninfo`, `compat`, `e2e`, `skills`, `deps` and `deps-dev` (used by Dependabot); commitlint warns about others. `release:` commits are created only by the `release` workflow.

- Write the summary in the imperative mood, in lowercase, without a trailing period, and keep the whole header within 100 characters (aim for about 72): `fix(handler): pass props to app.fetch`.
- Mark breaking changes with `!` after the type or scope and a `BREAKING CHANGE:` footer that explains how to migrate.
- Write the body as prose, one paragraph per line, and explain why rather than what.
- One logical change per commit. Do not mix formatting changes with behavior changes.

`CHANGELOG.md` is generated from these messages at release time (see below), so the type decides where a change is listed: `feat`, `fix`, `perf`, `refactor` and `docs` appear in the changelog, everything else does not.

## Pull requests

- Keep each pull request focused and add tests for any new behaviour.
- The pull request title must be a Conventional Commit message (the `pr-title` check runs commitlint on it), because pull requests are squash-merged and the title becomes the commit on `main`.
- Fill in the pull request template and make sure the full check set above passes. CI runs the unit tests on Node 22 and 24, the built package on Node 20, the Hono compat matrix, the end-to-end tests on the same Hono versions, and a gitleaks scan of the history.
- Any change to the API or the supported Hono versions must update the skill under `skills/` and the compatibility notes in the README in the same pull request.

## Agent skills

`skills/` holds the skills shipped to users of the package. Keep the structure: frontmatter with `name` (matching the directory) and `description` (say when to use the skill and when not to), a heading with the name, a short summary, then `## When to use` and `## Instructions`. `npm run check:skills` enforces this, and CI runs it.

## Releasing (maintainers)

Releasing is one manual step. From the Actions tab, run the `release` workflow (`workflow_dispatch`) and give it a `version` input: either a bump keyword (`patch` / `minor` / `major` / `prerelease`) or an explicit version like `1.0.0`. For the first release, pass `1.0.0` explicitly, since `package.json` already carries that version.

The workflow runs the checks, the unit tests, and the end-to-end tests on Hono v4 and v5, bumps `package.json`, builds, regenerates `CHANGELOG.md` with [git-cliff](https://git-cliff.org) (`cliff.toml`), publishes to npm with provenance via **trusted publishing** (OIDC, no `NPM_TOKEN` needed), pushes the version commit and tag, and creates a GitHub Release whose notes are the new changelog section. Do not edit `CHANGELOG.md` by hand. If a run fails after publishing, run the workflow again with the same version: it skips publishing a version that is already on npm and finishes the commit, tag and GitHub Release. Git hooks are skipped in the workflow (`SKIP_SIMPLE_GIT_HOOKS=1`), because the reserved `release:` commits do not pass commitlint.

Trusted publishing must be configured once on npmjs.com: package **Settings, Publishing access, Trusted publishers, GitHub**, pointing at this repository's `release.yml` workflow. The release workflow also needs the release GitHub App installed on this repository, with `RELEASE_APP_CLIENT_ID` as a variable and `RELEASE_APP_PRIVATE_KEY` as a secret.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](./LICENSE). Keep `LICENSE` as the plain MIT text, because GitHub detects the license from it. Notices for derived code go in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
