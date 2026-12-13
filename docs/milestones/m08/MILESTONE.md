# M08 — Without a browser

Status: done 2026-12-13 · opened 2026-12-04

A script, an agent or another program reads an application a contract serves, with no browser and no gateway server. `curl` against a gateway returns the shell and always will, because a static host runs nothing; what this milestone adds is a client that reads the chain itself, and a shell that says how.

Asked for by the Product Owner on 2026-12-03. It is numbered last so that no reference to M03 to M07 moves, and it runs outside the roadmap's order: it was in-flight work while the focus was elsewhere, so m08-t01 was built first, and the publish and m08-t02 waited until the focus moved to gw44 on 2026-12-13.

## Acceptance criteria

1. **A command.** `npx @dnzn/gw44 get <url>` from the published package returns the fixture's root and `widget.js` on both test chains, equal to the bytes `make verify` prints.
2. **A library.** A program importing `@dnzn/gw44` resolves a URL through `createGateway()` with an `Rpc` it supplies, under strict TypeScript.
3. **The package says nothing the repository has not published.** The tarball is the bundle, the declarations, a licence and a README written for it.
4. **The shell says what it serves.** `curl https://gw-test.dnzn.dev/` returns a body from which the contract, the chain and one endpoint can be read, and the `eth_call` it describes returns the document `make verify` hashes.
5. **A project's own domain needs no option.** `npx @dnzn/gw44 get https://gw-test.dnzn.dev/84532/widget.js` prints the chain's bytes with neither `--pin` nor `--config`.
6. **One composition.** The worker resolves through `createGateway()` as every other adapter does, `src/core/gateway.ts` is in `audits/SCOPE`, and the review of record has read it.

## Out of scope

- A server or an edge function, so plain `curl` never returns the contract's bytes. Roadmap § Not on the roadmap; decision 6 rejected the same shape for embeds.
- An MCP server. It is a second adapter beside `src/adapters/cli/` over the same `createGateway()`, filed when an agent that cannot run `npx` needs it.
- Following redirects, writing a file, or any verb but `get`.
- `/.well-known/` or any fourth file in the deployable.
- Verifying an endpoint's answer: M04, for the command line as for the worker.

## Needs from the Product Owner

- **Action: the first publish** — done: `@dnzn/gw44` 0.1.0 on 2026-12-13, after npm refused the bare `gw44` as too similar to `aws4` (decision 15), and 0.2.0 the same day with the recipe reading.
- **Focus** — given on 2026-12-13, when the focus moved to gw44.

## Close-out

Closed 2026-12-13. All six criteria are met, read against `https://gw-test.dnzn.dev` deployed from `b743541` (run [49177137378](https://github.com/dnznlabs/gw44/actions/runs/49177137378), pages `564f2481…` 10,354 B, worker `1d7610e9…` 8,065 B) and the published `@dnzn/gw44` 0.2.0.

| Criterion | Result | Evidence |
|:--|:--|:--|
| 1 — a command | met | `npx --prefer-online @dnzn/gw44@0.2.0 get`: `widget.js` 200, 8,525 B, `044139b7…` on both chains; the root on 11155111 `89863dcd…` and on 84532 `3a6a2986…`, 72,421 B each. `make verify`'s chain stage prints the same four hashes as the chain's, twelve of twelve `ok`; its browser stage did not run, because Chromium does not launch on this VM (`libnspr4.so`) |
| 2 — a library | met | A project with nothing but `@dnzn/gw44@0.2.0`, `@types/node` and `typescript`: `tsc` strict under `module: nodenext` exits 0, and the program resolves `/84532/widget.js` through `createGateway()` with its own `createFetchRpc` to 200, 8,525 B |
| 3 — the package says nothing the repository has not | met | 0.2.0 is 14 files, 57,928 B unpacked: `LICENSE`, `README.md`, `package.json` and `lib/`. Read from the registry at review of #134: no match in `lib/` for `dnzn`, `gw-test`, `rake` or a local path; the README names the test site in no example |
| 4 — the shell says what it serves | met | `curl https://gw-test.dnzn.dev/` carries the `gw44-config` element and the `cast` lines; the page's own `html()` line, pasted, gives `89863dcd…`, the document `make verify` hashes |
| 5 — a project's own domain needs no option | met | `npx --prefer-online @dnzn/gw44@0.2.0 get https://gw-test.dnzn.dev/84532/widget.js` prints `config: 84532:0x00a9… 11155111:0x00a9… (default 11155111), read from https://gw-test.dnzn.dev`, then 200, 8,525 B, `044139b7…` |
| 6 — one composition | met | The worker resolves through `composeGateway()`, the composition `createGateway()` wraps, so its build keeps one URL parser (#127). `audits/SCOPE` names `src/core/gateway.ts` and `src/core/recipe.ts`, and [`audits/2026-12-13/`](../../../audits/2026-12-13/AUDIT.md) read them: its one finding against them, A3, is fixed in `bd5e28e` |

**What the milestone leaves.** rake and drop still deploy from gw44 `3ee50fe`, so their shells publish no recipe and `gw44 get` on their domains needs `--pin` or `--config` until each redeploys (rake#454, drop#139). The no-option form costs one extra request, for the site's root. `SECURITY.md` § The reviewed commit still names the first review run ([#131](https://github.com/dnznlabs/gw44/issues/131), from review of #127); M09 closes it, since its review run is over a new build path. Building the deployable from the package is [M09](../m09/MILESTONE.md), proposed.

## Tasks

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m08-t01](tasks/m08-t01/TASK.md) | The package: `createGateway()`, the command line as an adapter, the library surface, `npm/` (criteria 1 to 3, short of the publish) | done: [#123](https://github.com/dnznlabs/gw44/pull/123), and `@dnzn/gw44` 0.1.0 published 2026-12-13 |
| m08-t02 | The shell's recipe and the command reading it; the worker moved onto `createGateway()`; one review run over the changed reviewed files (criteria 4 to 6) | done: [#127](https://github.com/dnznlabs/gw44/pull/127) and 0.2.0 [#132](https://github.com/dnznlabs/gw44/pull/132) |

## One-way doors

- **The npm name and each published version.**
- **The recipe's shape in the shell**, once a client other than ours reads it.
