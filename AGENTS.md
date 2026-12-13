# gw44

<!-- Project-specific only. Org-wide rules belong in ../shared/ORG.md. -->

> `../shared` is an optional sibling checkout. Without it, only this file applies.

## Overview

A static web gateway for ERC-8244 `html()` and ERC-5219 `request()`. Two shipped files, no server, no runtime dependencies. Scope is in `docs/ROADMAP.md`; § Not on the roadmap is as binding as the milestones.

## Repo Structure

- `src/core/` — the gateway, with no I/O: URL to target (`target.ts`), ABI (`abi.ts`), target to response (`resolve.ts`). The one port is `Rpc` in `ports.ts`. `gateway.ts` is `createGateway()`, URL to result in one call, which every adapter goes through; the worker uses its `composeGateway()`, so that its build keeps one URL parser.
- `src/adapters/rpc/` — `Rpc` adapters: `fetch.ts` (JSON-RPC, ordered failover), `memory.ts` (a map; the test backend) and `chains.ts` (the chains file's validator, for the build and the command line).
- `src/adapters/sw/` — the browser adapter: `sw.ts` the service worker, `boot.ts` the script inlined into `shell.html`.
- `src/adapters/cli/` — the command line: `cli.ts` behind the `CliHost` port in `host.ts`, with `node.ts` the real host, `memory.ts` the test one and `bin.ts` the published `gw44` command.
- `src/index.ts` — the npm package's library surface. A name is exported when a consumer needs it.
- `npm/` — the published package: its own `package.json` and `README.md`, with `lib/` built into it.
- `tools/` — `build.ts` (esbuild to `dist/`), `build-npm.ts` (the npm package to `npm/lib/`), `serve.ts` (a stand-in static host), `get.ts` (the command line run from source).
- `test/*.test.ts` unit, `test/e2e/*.e2e.ts` browser. `mk/*.mk` make targets, `procs/*.yml` the `make serve` processes.

## Commands

`make check` is what a PR must pass: `make test` (four strict typechecks, then unit tests) and `make e2e`. Run through `devbox run --`.

`make e2e` runs the browser suite once per engine in `ENGINES`, in order, stopping at the first failure; default `ENGINES=chromium`, names `chromium`, `firefox`, `webkit`, and any other name is a failure at load rather than a skip. `make browsers` installs them into Playwright's cache (Chromium as `chromium-headless-shell`). CI runs all three; `.github/workflows/ci.yml` is the gate on every push.

`make build PIN=<chain>:<address>` compiles one contract into the deployable: every URL on the origin serves it, the hostname is never read, and only that chain's endpoints are embedded. `make build CONFIG=<file>` does the same for one project's contract on each of several chains, each under `/<chain>/` with `/` redirecting to the default; `PIN` and `CONFIG` together is an error. Both empty is the ordinary build. `GW44_PIN` and `GW44_CONFIG` are the variables the tools read, and `tools/get.ts` honours both, printing a redirect rather than following it.

`make pack` builds the npm package into `npm/lib/`: `cli.js` (the `gw44` command, with `chains.json` compiled in), `index.js` and `types/`. It is a second build with its own tool, and nothing in it reaches a browser or `dist/`. **The package is the `npm/` directory, and is packed or published by naming it**: `npm pack ./npm`, and `make publish` for the release, which runs on `main` with a clean tree, runs `make test`, builds through `prepack` and calls `npm publish ./npm`. `make publish DRY=1` uploads nothing. Publishing is done by hand, after bumping `version` in `npm/package.json`.

`make audit` runs the security review of record: two language models in two harnesses read `audits/SCOPE` independently, blind, in a tree outside the repository, and a third pass reconciles them into `audits/<date>/AUDIT.md`. **It costs rate limit and wall clock — tens of minutes** (2026-11-20: 360 s, 355 s and 233 s for the two legs and the rollup) and needs both CLIs authenticated. `CODEX_MODEL`, `CLAUDE_MODEL` and `AUDIT_DATE` override what it runs. Audits are append-only and preflight refuses a date that already has one; the method, and why the legs run blind, are in `audits/README.md`.

`make check-site URL=<base url> [SITE_CONFIG=<file>] [EMBED=<chain>/<file>=sha384-…] [ENGINES="…"]` checks a **deployed** gateway in a browser, once per engine, and `VERIFY_SITE=<base url> make verify` adds a pass comparing the bytes that site serves with what the chain returns. Both need a site somebody deployed, so neither is reachable from `make check` or the workflow. The test site is `https://gw-test.dnzn.dev`, deployed by hand with the `pages-test` workflow from `main`, which takes the configuration as a dispatch choice of two committed fixtures. `SITE_CONFIG` must name the one the site was built from, because the default chain and the chain list are what most cases assert. `EMBED` is the pair `tools/embeds.sh` printed at deploy time; given it, two more cases run — a page on another origin embedding that URL under its `integrity`, and the same URL on a controlled page having been answered by the worker rather than by the host, which the response's `cache-control` and `etag` are what distinguish.

`tools/embeds.sh <site dir>` publishes the static copies a host page embeds, after `tools/build.ts` has written and checked its own three files. It reads each resource **twice** — through `tools/get.ts` under the configuration, and through `cast` cut apart by hand as `tools/verify.sh` does — and refuses to write a copy unless both agree byte for byte and the chain answered 200. It takes `GW44_CONFIG`, `GW44_CHAINS`, `GW44_EMBEDS` (space-separated paths) and optionally `GW44_SITE_URL` for the snippet's host, refuses a path that is not plain and relative, and refuses to overwrite one of the three built files. The reusable `deploy-pages.yml` runs it; nothing else does.

**None of `make verify`, `make audit` or `make check-site` is part of `make check`, and that is deliberate.** For verify, CI is offline. It reads live contracts over the public endpoints in `chains.json`, so making it a gate would make every push depend on somebody else's rate limit. It is the only target that touches a chain, it is absent from the workflow, and `make check` does not reach it. Run it by hand when the question is whether the gateway and the chain still agree.

## Conventions

- Strict TypeScript, erasable syntax only: Node runs `tools/` and `test/` directly, with no build step. Imports carry the `.ts` extension.
- No runtime dependencies. A dependency in the worker is code every visitor of every contract executes; adding one is a roadmap decision, not a PR detail.
- The core never throws to an adapter: `resolve()` returns a response for every failure. A new failure is a `GatewayErrorKind`, not an exception.
- Bytes from a contract or an RPC endpoint are hostile. Every ABI read is bounds-checked; error bodies are plain text and never built from a URL or from contract data.
- ABI test vectors come from `cast`, and the test-side encoder in `test/helpers.ts` is separate from `src/core/abi.ts` on purpose. Do not make the tests import the encoder they check.

## Gotchas

- `curl` against the gateway always returns the shell. That is correct. Use `make get URL=…`. A pinned or configured build's shell carries the recipe (`src/core/recipe.ts`): the configuration as a `gw44-config` JSON element, which `gw44 get` reads when neither `--pin` nor `--config` is given, and `cast` lines for a person. Its JSON is the `gw44.json` shape and a one-way door once another client reads it.
- **`UNHONOURABLE_HEADERS` in `src/adapters/sw/fallback.ts` is the list of headers the no-worker fallback cannot honour, and it pairs with the core's `PASSED_HEADERS`.** The fallback writes a contract's bytes into a page whose real headers are the static host's, so anything in that list would silently not apply and it declines instead. **A header added to what the worker passes through is considered for this list**, and a test asserts the pairing for the seven the core passes today. Two of the three conditions are tested in `test/fallback.test.ts` rather than a browser, because the fallback serves only a contract's root. **The check is live since #57**: a root document carries `content-security-policy: frame-ancestors 'self'` by default, and the fallback honours that one value — it renders only at the top level, which is stricter than the policy asks — and declines any other directive, including a wider `frame-ancestors`.
- **The worker answers `/gw44-sw.js` itself, with a 404 and no chain call, in every build** (#62). Under a pin every path is a resource of the contract, so without it a contract could serve its own bytes at the gateway's own script URL. The browser fetches the worker's script outside the fetch handler, so a worker update is unaffected.
- **A multi-chain build answers `/favicon.ico` itself, with a 404 and no call.** A one-contract build still asks the contract for it, because there every path is the contract's resource — so Firefox and WebKit, which request a favicon where the headless Chromium shell does not, cost a reverting call per page load on a pinned build and nothing on a configured one (#36).
- **Any change under `src/adapters/rpc/` moves `gw44-sw.js` and both pages**, because `src/adapters/sw/sw.ts` and `boot.ts` each import `createFetchRpc` from it; a pin changes all three files too. Whether the deployable moved is read from the hashes `make build` prints, never inferred from which source directories were edited.
- Four tsconfigs are typechecked, because a worker, a page and Node have different globals: `tsconfig.json` (core, command line, tools, unit tests), `.sw.json`, `.dom.json`, `.e2e.json`. `tsconfig.lib.json` is not one of them: it only emits the package's declarations for `make pack`.
- **A publish is staged, then released about five minutes later** (0.1.0 and 0.2.0, 2026-12-13). Until then the registry lists only a `0.0.0-stage` placeholder and the previous version, and a second `make publish` of the same version is a 409, not a retry. **`npx` caches the registry's listing**, so reading a release just published needs `npx --prefer-online @dnzn/gw44@<version>`; without it npx reports the version missing.
- **`devbox run -- npm i <pkg>` without `-g` installs into this repository**, because devbox runs at the root: it edits `package.json` and the lockfile, and `make publish` then refuses the dirty tree. To try the published package, use `npx`, never `npm i`.
- **`npm pack` with no directory packs the whole repository**, 133 files, because the root `package.json` has no `files`. The root stays `private` so that `npm publish` there is refused; `devbox run -- npm …` always runs at the root, whatever directory it was called from.
- **A new adapter calls `createGateway()`** and does not compose `parseTarget`, `pinnedTarget` and `resolve` itself. The worker calls `composeGateway()` with its build's one parser.
- `/gw44-sw.js` is reserved on every origin. The worker script must sit at the root to hold scope `/`, since a static host cannot send `Service-Worker-Allowed`.
- The path form (`/<chain>/<contract>/`) is loopback-only by design. Do not relax `isLoopback` to make a public demo work.
- In the path form a document's absolute URLs (`/widget.js`) miss the contract. Host form does not have this; it is a limit of local path URLs, not a bug.
- The e2e suite's no-service-worker case takes about four seconds: Playwright's block leaves `register()` pending, so the test waits out `WORKER_MS` in `boot.ts`.
- **Only Chromium launches on a machine without Firefox's and WebKit's system libraries, and this VM is one.** `make e2e ENGINES=firefox` or `webkit` exits non-zero at launch with Playwright's "Host system is missing dependencies" and a list — Firefox wants 18 libraries, starting `libasound.so.2`; WebKit wants more. That is a failure by design, never a skip, so an engine that cannot run is never mistaken for one that passed. **Open question 1 of m01-t01 took its default: the libraries are not installed here**, so the two engines are exercised in CI only.
- **Playwright's pre-launch host check is wrong under devbox, so `make e2e` disables it.** The check shells out to `ldd`; inside `devbox run --` that is nix's glibc `ldd`, which cannot see system libraries however they were installed, so it reports every library missing even on a machine that has them all — measured on the CI runner, where `ldd` outside devbox reports 0 "not found" on the same Firefox binary. `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1` lives in the `e2e` recipe in `mk/10-gateway.mk`, not in CI, because it is a property of devbox and not of a runner. Consequence worth knowing: `sudo npx playwright-core install-deps firefox webkit` is only useful **with** that skip in place; on its own it would change nothing.
- A case an engine genuinely cannot run is skipped **by name with the reason in the `test()` call**, so the reason appears in the run output. One exists: the forced-reload case drives the Chrome DevTools Protocol, which Playwright exposes on Chromium alone.
