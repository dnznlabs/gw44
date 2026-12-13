# M08 — Without a browser

Status: in flight · opened 2026-12-04 · not the focus

A script, an agent or another program reads an application a contract serves, with no browser and no gateway server. `curl` against a gateway returns the shell and always will, because a static host runs nothing; what this milestone adds is a client that reads the chain itself, and a shell that says how.

Asked for by the Product Owner on 2026-12-03. It is numbered last so that no reference to M03 to M07 moves, and it runs outside the roadmap's order: it is in-flight work while the focus is elsewhere, so only m08-t01 is built, and the publish and m08-t02 wait until the focus allows them.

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

- **Action: the first publish**, by hand, when the focus allows: `npm login` once, then `make publish` on `main`, with their account and second factor. The package is `@dnzn/gw44`: npm refused the bare `gw44` on 2026-12-13 as too similar to `aws4` (decision 15). A version cannot be taken back after 72 hours.
- **Focus**, before m08-t02 starts.

## Tasks

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m08-t01](tasks/m08-t01/TASK.md) | The package: `createGateway()`, the command line as an adapter, the library surface, `npm/` (criteria 1 to 3, short of the publish) | done: [#123](https://github.com/dnznlabs/gw44/pull/123), and `@dnzn/gw44` 0.1.0 published 2026-12-13 |
| m08-t02 | The shell's recipe and the command reading it; the worker moved onto `createGateway()`; one review run over the changed reviewed files (criteria 4 to 6) | in progress: the worker resolves through `composeGateway()`, the composition `createGateway()` wraps; a configured shell carries the recipe (`src/core/recipe.ts`) and `gw44 get` reads it; `audits/SCOPE` names both; the review run is [`audits/2026-12-13/`](../../../audits/2026-12-13/AUDIT.md). Open: a deploy to the test site, then criteria 4 and 5 read against it |

## One-way doors

- **The npm name and each published version.**
- **The recipe's shape in the shell**, once a client other than ours reads it.
