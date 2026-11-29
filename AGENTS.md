# AGENTS.md — aibridgejs

Instructions for AI coding agents (Claude Code, Codex, Cursor and others) working in this repository. Human contributors can read it too. Package-specific rules live in `CONTRIBUTING.md`; this file holds the rules shared by the whole ai\*js family.

## What this repo is

`aibridgejs` is one of eight independent ai\*js packages (aiecsjs, aispritejs, aiaudiojs, aieventjs, aifsmjs, aiquadtreejs, aipooljs, aibridgejs) for browser games. Each package is its own git repo and its own npm package.

The family is the owner's own toolkit for building their own games. Overlap with mature libraries (mitt, howler, XState, bitECS) is deliberate: the goal is one consistent API style that the owner controls and that AI agents can keep maintaining under the same rules. Do not propose replacing a package with an external library on popularity grounds.

The first game built on the family is the acceptance test for v1.0. Add or change API only when that game (or another real consumer) needs it. When the game repeats the same pattern, move it into the matching package with tests.

Read before changing code, in this order:

1. `README.md` (scope, non-goals, API overview)
2. `STABILITY.md` (which exports are stable, experimental or internal)
3. `REVIEW.md` (open backlog and known, documented limitations)
4. `CONTRIBUTING.md` (package-specific rules and required tests)

A limitation listed in `REVIEW.md` as Documented or Deferred is a decision, not a bug to fix. Do not change it without the owner's agreement.

## Who does what

Development and maintenance run primarily through the Codex CLI on the owner's machine: Codex reviews the problem, then implements; Claude verifies (regression test fails on the old code, full gate on the committed tree) and reports. Neither pushes, merges or releases without the owner's explicit approval.

## Hard rules

- No runtime dependency on other ai\*js packages, and never import them from `src/`. Each package ships its own small helpers instead. This does not cover `devDependencies`.
- `src/` is framework-agnostic: no PixiJS, Svelte, React, DOM-renderer or Node-only imports outside the subpaths that already exist for them.
- Do not add runtime dependencies. Adding a devDependency needs a reason in the PR.
- Keep peers in `peerDependencies` and a compatible version in `devDependencies` for tests. Never move a peer to `dependencies`. Get the owner's approval before adding a peer or widening its version range.
- The main entry point may import a required peer when core functionality uses it, as aiaudiojs does with `howler`.
- Mark optional peers with `peerDependenciesMeta.<peer>.optional: true`. Import them only within their dedicated subpath, including type-only imports. Keep the root entry point usable without them (aispritejs uses `pixi.js` types only in `/pixi`, and aifsmjs uses `fast-check` only in `/pbt`).
- TypeScript strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. No new `any` in `src/`; use `unknown` and narrow it.
- Do not expose `internal/*`. A new public export must be added to `STABILITY.md` in the same change.
- Do not raise a gzip budget in `scripts/check-size.mjs` without a rationale in `CHANGELOG.md` and the owner's agreement.
- Do not add features without a consumer. A new API needs a concrete caller (a demo, a game, or an open issue that names one). This is in addition to any "discuss before implementation" rule in `CONTRIBUTING.md`, not a replacement for it.
- Do not add entries to `allowBuilds` in `pnpm-workspace.yaml` without reading the install script it would allow.

## How to change code

1. Write the regression test first, in `test/` next to the existing tests for that module, and confirm it fails against the current `src/`.
2. Make the smallest fix that turns it green. One defect per commit.
3. Update `CHANGELOG.md` under `## [Unreleased]` (add the heading if it is missing) and the matching `REVIEW.md` row.
4. After editing any file that `scripts/build-llms-full.mjs` concatenates (`README.md`, `CHANGELOG.md`, `STABILITY.md`, `CONTRIBUTING.md`, and `examples/README.md` where the script lists it), run `pnpm build:llms` so `llms-full.txt` matches. `llms.txt` is maintained by hand.
5. The status banner in `README.md` and `README_ZHTW.md` must name the `package.json` version (`pnpm verify:docs` checks this).
6. Behaviour changes outside the stated task, semantic side effects, and anything that could be a breaking change go to the owner as a question. Do not decide them yourself.

## Verification

The release gate is the full `pnpm prepublishOnly`; the exact steps are in this package's `package.json` scripts. The local workflow list in `CONTRIBUTING.md` is a shorter day-to-day subset and may omit steps such as `verify:exports`; when the two differ, `prepublishOnly` wins. Running only `pnpm test` or `pnpm build` is not verification.

This repo pins pnpm 12 through `packageManager`. A global pnpm 9 (seen with 9.12.3) fails with `packages field missing or empty`. Run pnpm through corepack, for example in a container:

```bash
docker run --rm -v "$PWD":/work -w /work -e CI=true -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 node:24 \
  bash -c 'corepack enable && pnpm install --frozen-lockfile && pnpm prepublishOnly'
```

Node 25 and later no longer bundle corepack: on `node:26`, run `npm i -g corepack` before `corepack enable`. CI is unaffected because it installs pnpm with `pnpm/action-setup`.

CI runs the Node versions listed in `.github/workflows/ci.yml`; `engines.node` in `package.json` is the supported floor. Coverage floors are set in `vitest.config.ts`; do not lower them. Report the raw gate output, not a summary of it.

A subagent's or another tool's report that the gate passed is a lead, not a result. Re-run the gate on the committed tree before claiming it is green.

## Actions that need the owner's explicit approval

- `git push`, opening or merging a PR, creating or pushing a tag.
- Changing `version` in `package.json` (and `src/version.ts` where it exists), or editing a released `CHANGELOG.md` section.
- Anything that triggers `publish.yml`: pushing a version tag, or a manual dispatch with `dry_run=false` (which publishes too and skips the tag/version check). Publishing runs through GitHub OIDC with provenance. Never run `npm publish` locally.
- Force pushes, history rewrites, deleting branches or tags.

If a release run fails, report which step failed and stop. Whether to move or recreate a tag is the owner's decision.

## Style

- Docs and code comments in English with British spelling; the `README_ZHTW.md` translation in Traditional Chinese (Taiwan).
- Keep README examples short and runnable; longer examples go under `examples/`.
- Throw the error types that `STABILITY.md` documents for that API. Misuse errors use the package's named error class and message prefix where the package already does so; some APIs deliberately throw built-in `TypeError`, `RangeError` or `DOMException`.
