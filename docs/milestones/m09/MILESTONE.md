# M09 — Build from the package

Status: in flight since 2026-12-13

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

## Tasks

| Task | Goal | Status |
|:-----|:-----|:-------|
| m09-t01 | `gw44 build` in the package: compiled templates, substitution, the shared validators and gates; the byte-for-byte check in CI (criteria 1 to 3) | in review: [#135](https://github.com/dnznlabs/gw44/pull/135) |
| m09-t02 | Provenance and the CI publish; `deploy-pages.yml` on `gw44-version`; the test site deployed through it; the review run (criteria 4 to 6) | not started |

## One-way doors

- **The `build` command's options and output**, once a project's workflow calls it.
- **`gw44-version` as the workflow's input**, once a caller passes it.
- **The trust root of a deployment** moves from a git commit to an npm version. Criterion 4 is what keeps the two tied; without it, a compromised npm account is a compromised gateway for every project that upgrades.
