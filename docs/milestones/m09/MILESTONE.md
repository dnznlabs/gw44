# M09 — Build from the package

Status: done 2026-12-13 · opened 2026-12-13

A project builds its gateway from a published version of `@dnzn/gw44`, not from a checkout of this repository at a commit. `npx @dnzn/gw44@<version> build --config gw44.json --chains chains.json` writes the same three files `make build` writes at the commit that version was published from, byte for byte, with no clone, no devbox and no bundler on the deployer's machine; the reusable workflow builds from a package version instead of checking out this repository at a second pinned commit.

Asked for by the Product Owner on 2026-12-13, once the command line was published (M08). It runs outside the roadmap's order, as M08 does, and is numbered after it.

## Why

Today a project's workflow calls `deploy-pages.yml` and passes it a commit (`gw44-ref`), which it checks out, installs its toolchain through devbox and runs `tools/build.ts` with esbuild. That works, and it ties every project to this repository's toolchain and to a build commit nobody can read; the `uses:` pin on the workflow file itself stays. A package version is the unit a deployer already understands, it builds anywhere Node runs — a laptop, another CI, another static host — and two people with the same version and the same two files get the same three hashes.

## Acceptance criteria

1. **The command.** `npx @dnzn/gw44@<version> build --config <file> --chains <file> [--out <dir>]` writes `index.html`, `404.html` and `gw44-sw.js` and prints their hashes in `make build`'s format. `--pin <chain>:<address>` builds one contract; neither option is the ordinary build. The validators, the size gate, the three-file rule and the write-nothing-on-failure behaviour (#73, #74) are the build's, not copies of them.
2. **One build path.** `make build` moves onto the templates: it compiles them, then substitutes, through the same code `gw44 build` runs. A template compiled with markers cannot reproduce today's per-configuration output, because the minifier's choices move with what is defined, so there is one path and not two to keep equal. For the ordinary build, `--pin` and both committed fixtures, the package at a version writes the same three files as `make build` at the commit that version was published from, and CI asserts it on every push.
3. **No bundler at build time.** The package carries the worker and the boot script already compiled, one of each for a pinned and an unpinned build, with markers where the chains and contracts go; `build` validates its inputs and substitutes them. It installs nothing: the package keeps no dependencies, and esbuild stays a dev dependency of this repository.
4. **A version is traceable to source.** Each version is published from a GitHub Actions run, triggered by a version tag, through npm trusted publishing with no stored token, and carries npm provenance naming the commit and workflow it was built from. A reader rebuilds the package's compiled files from that commit with `make pack` and compares them. `make publish` by hand is retired.
5. **The workflow takes a version.** `deploy-pages.yml` takes `gw44-version` (an exact version, no range) in place of `gw44-ref`, builds with `npx`, and keeps `expect`, `embeds` and `verify-only` as they are. A caller on `gw44-version` gets no gw44 checkout and no devbox, embeds included: the core's read of each embed is `npx @dnzn/gw44@<version> get`, the independent read is `cast` from Foundry installed in the job, and `tools/embeds.sh`'s rule — both reads agree byte for byte and the chain answered 200, or nothing is written — is unchanged. `pages-test.yml` deploys `gw-test.dnzn.dev` through it, and `make check-site` passes against the result.
6. **Reviewed.** The substitution code and the package's build path are in `audits/SCOPE`, and one review run has read them.

## Out of scope

- Changing what the gateway does. The three files' behaviour and the recipe are M01 to M08's. Their bytes and hashes change once, when `make build` moves onto the templates (criterion 2); every deployment's `expect` is re-read at its next deploy, as at any gw44 upgrade.
- Hosts other than GitHub Pages in the workflow. `build` makes them possible; a second reusable workflow waits for a project that needs one.
- Moving rake and drop. Each adopts it in its own redeploy (rake#454, drop#139), under its own focus, and preferably after m09-t01 lands, so each re-reads `expect` once rather than twice.
- Removing the commit-pinned path at once. `gw44-ref` keeps working until no caller uses it, and is removed then.

## Needs from the Product Owner

- **Decided 2026-12-13: publishing from CI.** Trusted publishing from a tag-triggered workflow, with the version bump still a reviewed PR (decision 16). Rejected: publishing by hand, which leaves criterion 4 to a hash list nobody checks unless they go looking.
- **Action: trusted publishing on npm.** In `@dnzn/gw44`'s npm settings, a GitHub Actions trusted publisher: `dnznlabs` / `gw44`, workflow `publish.yml`, environment `npm`. And on GitHub, an environment `npm` with the Product Owner as required reviewer and a `v*` tag rule, so a tag alone cannot publish. Both are the Product Owner's accounts; m09-t02 writes `.github/workflows/publish.yml` to match. Disallowing tokens on npm waits until the first CI publish has worked.
- **Approval of this milestone**, which is new work on gw44 while it is the focus.

## Close-out

Closed 2026-12-13. All six criteria are met, read against the published `@dnzn/gw44` 0.3.0 and `https://gw-test.dnzn.dev` deployed from it with `gw44.two-chains.json` (run [49206999933](https://github.com/dnznlabs/gw44/actions/runs/49206999933), pages `3c1b31d4…` 10,347 B, worker `4485388c…` 8,055 B).

| Criterion | Result | Evidence |
|:--|:--|:--|
| 1 — the command | met | `npx --prefer-online @dnzn/gw44@0.3.0 build --config test/fixtures/gw44.two-chains.json --chains chains.json --out <dir>` prints `built <dir>/ (pinned to 84532:0x00a9… 11155111:0x00a9…, default 11155111):` and the three hashes above, in `make build`'s format. The gates are `src/adapters/build/assemble.ts` and `output.ts`, which `make build` runs too (#135) |
| 2 — one build path | met | `tools/build.ts` is `gw44 build` run from source. `tools/check-pack.sh` against the registry's 0.3.0 tarball: same bytes for the ordinary build, a pin and both fixtures, as against `make build` at `210e8d8`, the commit 0.3.0 was published from. CI runs `make check-pack` on every push |
| 3 — no bundler at build time | met | 0.3.0 declares no dependencies: 15 files, 106,920 B unpacked, the four templates compiled into `lib/cli.js` |
| 4 — traceable to source | met | Published by `publish.yml` run [49205462484](https://github.com/dnznlabs/gw44/actions/runs/49205462484) on tag `v0.3.0`, staged and released on npm by the Product Owner. Its SLSA provenance names `refs/tags/v0.3.0` at `210e8d8`. `make publish` is a dry run only |
| 5 — the workflow takes a version | met | `pages-test` with `gw44-version: 0.3.0` built with the package's `gw44 build`, and its `lib/embeds.sh` wrote `widget.js` on both chains with both reads agreeing (`sha384-8BWW…t9I`). The live site serves the hashes above. `make check-site` with `SITE_CONFIG=test/fixtures/gw44.two-chains.json`, that `EMBED` and `ENGINES="chromium firefox webkit"`, from a checkout at `210e8d8`: exit 0, all nine cases in each engine, both embed cases included (Lakos, review of #146) |
| 6 — reviewed | met | `audits/SCOPE` names `src/adapters/build/`, `src/adapters/cli/cli.ts`, `node.ts`, `bin.ts`, `tools/templates.ts` and `tools/build-npm.ts`, and [`audits/2026-12-13c/`](../../../audits/2026-12-13c/AUDIT.md) read them at `cb896e6`. Nothing against them is above Low; the disposition is in `SECURITY.md` (#144). No scoped file changed between `cb896e6` and `210e8d8` |

**What the milestone leaves.** rake and drop still build from a gw44 commit; each moves to `gw44-version` in its own redeploy (rake#454, drop#139). `gw44-ref` stays until neither uses it. Tokens that bypass 2FA were disallowed on npm on 2026-12-13, after the first CI publish. The review run's new findings are carried in #140 to #143 and #145, and whether committed transcripts keep the harness's metadata is still #66. `npm view … gitHead` is empty for a version published from CI, so `docs/DEPLOY.md` § 7 now reads the commit from the provenance attestation (#147).

## Tasks

| Task | Goal | Status |
|:-----|:-----|:-------|
| m09-t01 | `gw44 build` in the package: compiled templates, substitution, the shared validators and gates; the byte-for-byte check in CI (criteria 1 to 3) | done: [#135](https://github.com/dnznlabs/gw44/pull/135) |
| m09-t02 | Provenance and the CI publish; `deploy-pages.yml` on `gw44-version`; the test site deployed through it; the review run (criteria 4 to 6) | done: [#136](https://github.com/dnznlabs/gw44/pull/136), `@dnzn/gw44` 0.3.0 published from CI, and the review run [#144](https://github.com/dnznlabs/gw44/pull/144) |

## One-way doors

- **The `build` command's options and output**, once a project's workflow calls it.
- **`gw44-version` as the workflow's input**, once a caller passes it.
- **The trust root of a deployment** moves from a git commit to an npm version. Criterion 4 is what keeps the two tied; without it, a compromised npm account is a compromised gateway for every project that upgrades.
