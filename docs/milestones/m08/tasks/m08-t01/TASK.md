# m08-t01 — The package

Milestone: [M08](../../MILESTONE.md)

An npm package that resolves a gateway URL from the chain, as a command and as a library, built without changing a file a visitor's browser runs.

Planned on 2026-12-03 as m02-t05, on a branch cut from a `main` 56 commits stale; M02 had closed. Re-homed here at review of #123 on 2026-12-04, with the two steps that change reviewed files moved to m08-t02.

## Plan

1. **`createGateway()` in `src/core/gateway.ts`.** URL to result in one call: a response, a redirect that is reported and not followed, or `unnamed` for a URL that names no contract. It never throws, and it passes the configuration's framing setting to `resolve()` (#57). Every adapter outside the browser goes through it. `sw.ts` composes the same calls by hand and is a reviewed file, so moving it is m08-t02's.
2. **The command line as an adapter**, `src/adapters/cli/`. `cli.ts` is `createCli(host, defaults)` and reaches the machine only through the `CliHost` port in `host.ts`: the environment, reading a file, the two output streams, a clock and the `Rpc` factory. `node.ts` is the real host and `memory.ts` the test one. `bin.ts` is the published entry, with `chains.json` compiled in (decision 4). `tools/get.ts` is the same adapter run from source, so `make get`, `tools/verify.sh`, `tools/embeds.sh` and the package cannot drift apart.
   - `gw44 get <url> [--pin <chain>:<address> | --config <file>] [--chains <file>] [--rpc <chain>=<url>]…`.
   - Endpoints, from the built-in list, a file or `--rpc`, pass `parseChains()` from `tools/chains.ts`, the build's validator (#63).
   - `--pin` or `--config` given means neither `GW44_PIN` nor `GW44_CONFIG` is read. With neither option, a variable set but empty is refused, as the build refuses it (#73).
   - Exit 0 below status 400, 1 for an error response, 2 for a mistake in the arguments: an unreadable or malformed configuration or chains file is a mistake, never a 404.
3. **The library surface**, `src/index.ts`: `createGateway`, `createFetchRpc`, `createMemoryRpc`, `parsePin`, `parsePins`, the error and port types. A name is added when a consumer needs it.
4. **The package is `npm/`**: its own `package.json` and a README written for it. `tools/build-npm.ts` (`make pack`) writes `npm/lib/cli.js`, `npm/lib/index.js` and `npm/lib/types/`, unminified, and copies the licence. The root `package.json` stays `private`, so a publish from the root is refused rather than shipping the repository. CI builds the package. No runtime dependency.
5. **Docs.** `README.md` § Without a browser; `AGENTS.md` § Repo Structure, § Commands and § Gotchas; roadmap decision 15.

## Acceptance criteria

- The tarball of `npm pack ./npm`, installed into an empty project: `npx gw44 get` returns the fixture's root and `widget.js` from the test chains, and a strict TypeScript program importing `gw44` typechecks and runs.
- The tarball holds `lib/`, `package.json`, `README.md` and `LICENSE` and nothing else, and none of them names the test site, a project or a person.
- A chains file of the wrong shape exits 2 naming the file; an option beats a variable of the other name; a root document carries `content-security-policy: frame-ancestors 'self'` unless the configuration says `"frame": "any"`. Each has a test.
- No file in `audits/SCOPE` differs from `main`, and the hashes `make build` prints are those of `main` at the branch point.
- `devbox run -- make check` exits 0; CI green in three engines.

## Out of scope

- The publish: the Product Owner's, when the focus allows ([M08](../../MILESTONE.md) § Needs).
- The shell's recipe, the command reading it, the worker on `createGateway()` and `src/core/gateway.ts` in `audits/SCOPE`: m08-t02.
- Publishing from a workflow.

## Open questions

1. **`src/adapters/cli/cli.ts` imports `parseChains` from `tools/chains.ts`.** A source file reaching into `tools/` is the wrong direction, and the validator belongs beside the `Chains` type it returns. Moving it changes `tools/build.ts`, a reviewed file, so it is offered to m08-t02. Default: leave it until then.

## Context

- Roadmap decisions 4, 6 and 15; § Not on the roadmap.
- The review of #123 at `04d0bbd`.
