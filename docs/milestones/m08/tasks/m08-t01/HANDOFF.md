# m08-t01 — handoff

PR: #123 · Branch: `feat/m02-t05-cli` · 2026-12-04 · amended at review

<!-- The review at `04d0bbd` requested changes. Its root cause was the author's: the branch was cut
     from a local `main` 56 commits behind `origin/main` and never fetched. It is rebased onto
     `84149d3`, and § The review's items answers each one. -->

The package is built and not published. `createGateway()` is the one composition outside the browser, the command line is an adapter behind a `CliHost` port, `tools/get.ts` runs that adapter from source, and `npm/` is the package with its own README. No file a visitor's browser runs changed.

**The publish is not in this PR**, and neither is anything that changes a reviewed file. Both wait for the focus: [M08](../../MILESTONE.md) § Needs, and m08-t02.

## Acceptance criteria

| AC | Result | Evidence |
|:---|:-------|:---------|
| The installed tarball resolves the fixture and typechecks in a strict consumer | pass | `npm pack ./npm` installed into an empty project: `tsc` strict under `module: nodenext` exits 0 and the program runs; `npx gw44 get …/84532/widget.js --config test/fixtures/gw44.two-chains.json` gives SHA-256 `044139b7…`, 8,525 B; the root on `11155111` is 200, 72,421 B, with `content-security-policy: frame-ancestors 'self'`. Read from the live test chains, 2026-12-04 |
| The tarball is `lib/`, `package.json`, `README.md`, `LICENSE` and nothing else, naming no site, project or person | pass | 14 files, 13.2 kB packed. `grep -c 'dnzn\|gw-test\|rake'` over `npm/lib` and `npm/README.md` is 0 in every file |
| The three behaviours the review found each have a test | pass | `test/cli.test.ts`: "a chains file of the wrong shape…" (six shapes, the review's four among them), "an option beats the environment…", "a root document carries the configuration's framing setting"; also "a variable set but empty…" |
| No file in `audits/SCOPE` differs from `main`; the build's hashes are `main`'s | pass | `git diff --stat origin/main` over the fifteen listed paths is empty. Ordinary build at the head and at `84149d3`: `gw44-sw.js` `01dade03…` 8,007 B, `index.html` `7bdf2cf0…` 9,492 B |
| `devbox run -- make check` exits 0 | **partly** | `make test` exits 0: 136 unit tests, 0 fail (118 on `main`, plus 13 for the command and 5 for `createGateway()`). **`make e2e` was not run here**: Chromium does not launch on this machine (`libnspr4.so: cannot open shared object file`), a missing system library and not a change in this branch |
| CI green in three engines | see the PR | No run existed at `04d0bbd` because the branch conflicted with `main`, and GitHub starts no `pull_request` run for a pull request it cannot merge. Actions is enabled (`actions/permissions`: `enabled: true`). The run at the rebased head is the evidence, and it is the first run of the changed `ci.yml` |

## The review's items

| # | Item | What was done |
|:--|:-----|:--------------|
| 1 | Merging would re-open M02 and regress three rows; M02 is closed | Rebased onto `84149d3`. `docs/milestones/m02/` is untouched. The work is [M08](../../MILESTONE.md), a new milestone, ruled by the Product Owner on 2026-12-04; the steps that were to join m02-t04 are m08-t02 |
| 2 | The rebase dropped #63 and #57 | Endpoints pass `parseChains()`, the build's validator, whether from the built-in list, a file or `--rpc`. `createGateway()` passes `pins?.frame ?? "self"` to `resolve()` |
| 3 | A malformed `--chains` file was a 404 | Exit 2 with the file named, by item 2's validator |
| 4 | An option lost to a variable of the other name | `--pin` or `--config` given means neither variable is read |
| 5 | `src/core/gateway.ts` is core code outside `audits/SCOPE` | Unchanged here, since nothing a browser runs imports it. M08 criterion 6 makes the worker's move, the `SCOPE` line and the review one piece of work, m08-t02's |
| 6 | `ci.yml` changed and no run exists | See the last row above |
| 7 | No `HANDOFF.md` | This file |

The open questions: the package README is a short one written for it, in `npm/`; the name was measured free by the review; `engines` is Node 22, after the packed command returned the same `widget.js` hash on Node 22.23.5.

The smaller ones: a redirect's time is measured, and the memory host's clock advances so a test can tell; `--rpc` is validated by `parseChains()` and the unreachable `URL.canParse` is gone; a variable set but empty is refused as the build refuses it.

## Discoveries

1. **`npm pack` at the repository root packs the repository**: 133 files, the audits and their transcripts among them, because the root `package.json` has no `files`. It happened once here, into a scratch directory, when `devbox run` ignored the directory it was called from. The root is `private`, so a publish there is refused; the package is always named, `npm publish ./npm`. `AGENTS.md` § Gotchas.
2. **esbuild reads the working directory when it is imported**, so a `process.chdir()` in the build tool comes too late for it; `tools/build-npm.ts` passes `absWorkingDir`.
3. **`src/adapters/cli/cli.ts` imports from `tools/`** for the validator. `TASK.md` open question 1.
