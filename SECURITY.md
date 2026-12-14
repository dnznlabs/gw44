# Security

> **Purpose:** What gw44 trusts, what it defends, and what it does not, and what a review of the code that ships found.

## Reporting a vulnerability

Use GitHub private vulnerability reporting on this repository. Do not open a public issue. No bounty.

## Review status

**Date:** 2026-11-20
**Method:** a **two-model agent review** — two language models in two harnesses read the scoped files independently and blind, in a tree holding nothing else, and a third pass reconciled them; the method, its limits and what "reproducible" does and does not mean are in [`audits/README.md`](audits/README.md). **This is not an independent audit** and should not be cited as one: it was commissioned, prompted and run by the people who wrote the code, and both legs are language models with correlated and unmeasured blind spots.
**Scope commit:** `be92f1f7fcb34121bd7c05203411850fbb64dd5f` — the code as it ships after M01's builds, with the review's own scaffolding added and no file in scope changed since.
**Scope:** twelve files — everything a visitor's browser runs (`src/core/`, `src/adapters/rpc/`, `src/adapters/sw/`, including `shell.html`) plus `tools/build.ts`, the program that compiles the endpoints and contracts into the worker and substitutes the boot script into the page. Excluded, each with its reason in [`audits/SCOPE`](audits/SCOPE): `test/`, which is not shipped; `tools/get.ts`, `tools/serve.ts`, `tools/verify.sh` and `tools/verify-browser.ts`, which never reach a visitor; `chains.json`, which is data a deployer replaces. The per-file hashes at the scope commit are in [`audits/2026-11-20/BLIND.md`](audits/2026-11-20/BLIND.md).
**Result:** 16 findings accepted — **2 High, 5 Medium, 9 Low** — and 9 informational items carried without grading. None was rejected. Six of the sixteen were reported by both legs. The rollup is [`audits/2026-11-20/AUDIT.md`](audits/2026-11-20/AUDIT.md).
**External audit:** none.

**Second run, 2026-11-21.** The same method over the same scope plus `src/adapters/sw/fallback.ts`, after the fixes below, because a fix under review scope is followed by one more run over the files it touched. Scope commit `7f1cf00`. **20 findings accepted, 1 High, 2 Medium, 12 Low, 5 informational**, five of them reported by both legs; the rollup is [`audits/2026-11-21/AUDIT.md`](audits/2026-11-21/AUDIT.md). **Neither leg re-reported the three findings fixed below**, and both said in their own no-finding sections that the code is now bounded or restricted. The High is the shared origin of F1, which is roadmap decision 9 and unchanged; the two Medium are the root's missing headers ([#57](https://github.com/dnznlabs/gw44/issues/57)) and the host form's shared registrable domain, both already recorded here.

**Third run, 2026-11-21b.** The same method over the same scope plus `tools/chains.ts` and `tools/inline.ts` — fifteen files — after the eight fixes of m02-t04, and with a known answer that for the first time grades **whether a leg re-reports a closed finding**. Scope commit `e289e67`; the rollup is [`audits/2026-11-21b/AUDIT.md`](audits/2026-11-21b/AUDIT.md). **18 findings accepted, 1 High, 2 Medium, 8 Low, 7 informational.** The run letter is in the directory name because this is the second run on that calendar day and the runner refuses to merge into an existing dated directory. **Neither leg re-reported any of the eight as open**, and neither repeated the `__proto__` claim the previous run corrected: leg 1 confirmed six of the eight and leg 2 five, with #73 and #82 silent in both. The High is again the shared origin, which is roadmap decision 9. What the run is worth reading for is the five **narrower** gaps the legs found inside the fixes, all of which are below: a percent-encoded spelling of the worker's path, which this project fixed before publishing the run; the framing default saying nothing between chains that share an origin; a same-origin document resetting rather than spending the reload counter; the inline escape's behaviour in a `u`-flagged regular expression; and the pre-write gate comparing names rather than following links.

**Fourth run, 2026-12-13.** The same method over eighteen files: the third run's fifteen with `tools/chains.ts` moved to `src/adapters/rpc/chains.ts`, plus `src/core/gateway.ts` and `src/core/recipe.ts`, which m08-t02 put on the browser's path and into the shell. Scope commit `144ab12`; the rollup is [`audits/2026-12-13/AUDIT.md`](audits/2026-12-13/AUDIT.md). **15 findings accepted, 1 High, 1 Medium, 9 Low, 4 informational**, six reported by both legs. Neither leg re-reported any of the eight fixes as open. The one finding against the new code is A3, the recipe's unquoted endpoint, fixed before merge; the High and the Medium are A1 and A2 again.

**Fifth run, 2026-12-13c.** The same method over twenty-five files, after M09 moved the site build into the package: the fourth run's eighteen with `tools/inline.ts` moved to `src/adapters/build/`, plus the rest of that directory (`assemble.ts`, `output.ts`, `templates.ts`), `src/adapters/cli/cli.ts`, `node.ts` and `bin.ts`, `tools/templates.ts` and `tools/build-npm.ts` — the code `npx @dnzn/gw44 build` runs. Scope commit `cb896e6`; the rollup is [`audits/2026-12-13c/AUDIT.md`](audits/2026-12-13c/AUDIT.md). **17 findings accepted, 1 High, 2 Medium, 9 Low, 5 informational**, five reported by both legs. Neither leg re-reported any of the eight fixes as open. The letter is there because an earlier run that day, `2026-12-13b`, failed when its second leg's API calls stalled, and left nothing. The High and the first Medium are A1 and A2 again; nothing in the new build path is above Low.

## Trust model

A visitor trusts three things, and the gateway adds no fourth:

1. **The static host**, for two files. Whoever can change `gw44-sw.js` controls every origin under the gateway. It is 7 KB with no dependencies so that it can be read, and built reproducibly so that it can be checked.
2. **The RPC endpoint** named in `chains.json`. Its answer is taken as the chain's. A lying endpoint can serve any document at a contract's origin. Not defended today; quorum and proof verification are on the roadmap.
3. **The contract**, for its own origin and nothing else — **except where an origin holds more than one contract.** A build configured with several chains of one project serves them all from one origin, so each of those contracts is trusted for every one of them: see F1 below. On loopback, the path form does the same across arbitrary contracts, by design.

There is no gateway server and no server-side cache, so there is no operator who can serve a stale or altered document without changing one of those two files.

## Findings — disposition

Every finding the 2026-11-20 review accepted, with its state. **Rows are never removed**; a finding that is fixed becomes a row that says so. `AUDIT.md` carries the mechanism, the measurement and which leg found what; this table is the state.

The three states are: **limit** — a property that is stated and accepted, with where it is stated; **carried** — an open issue, linked, which the milestone's review decides on; **fix in m01-t07** — referred to its own task and deliberately not fixed by the review that found it, so that a fix under review scope is followed by one more review run over the files it touched.

| ID | Severity | Finding | State |
|:---|:---------|:--------|:------|
| F1 | High | Several chains of one project share one origin: storage, worker registration and a granted wallet connection are shared across them, and `src/core/target.ts:21-23` claims the opposite | **limit** — roadmap decision 9, and § Trust model above; the property stands, and the comment is **corrected** in `7f1cf00` (`src/core/target.ts`), with no behaviour change. The 2026-11-21 run reports the shared origin again as its only High, which is decision 9 and not a defect |
| F2 | High | The no-worker fallback keeps only `content-type`, so a contract's CSP, framing and sniffing headers are dropped, and `renderInline` is not restricted to the root as its comment claims | **fixed** in `7f1cf00`. The fallback now renders only at the top level, only at the contract's root, and only when the response carries no header it cannot honour; otherwise it shows one sentence. Covered by `test/fallback.test.ts` (the root and header conditions, each header on its own) and by `test/e2e/gateway.e2e.ts`'s "without service workers a non-root path is declined, not rendered" in three engines. **The framing route the legs disagreed over was measured on 2026-11-21 and does not work**: in all three engines the shell loads inside a cross-origin frame and the fallback never renders there, with the same context at the top level rendering as a control — so leg 1's Medium was the better grade, and the next run should carry that as a superseding entry |
| F3 | Medium | Aliased ABI header offsets amplify a capped response about 128× into decoded strings; measured 509 MB of RSS from 4.2 MB of return data | **fixed** in `a830140`. `MAX_HEADER_BYTES` is 16,384 and the key and value byte lengths are summed and checked **before** either is decoded, because decoding is where the copy is paid for. The count cap stays. Covered by `test/abi.test.ts`'s "headers that alias one string are refused before any of them is decoded", which fails at that commit's parent |
| F4 | Medium | `hexToBytes`'s regex overflows the backtrack stack above ~4 MiB, so a 4–8 MiB return value is downloaded from every endpoint in turn and the visitor gets a 502 that blames them | **fixed** in `a830140`. Validated in the conversion loop with no regular expression, so no `RangeError` can leave it. Measured here: 3 MiB decoded in 75 ms before and **14 ms** after, and 4, 5 and 8 MiB each threw before and now decode in 19, 22 and 39 ms. Covered by `test/abi.test.ts`'s "eight mebibytes of hex decode" and "one bad character at the end of a large string is bad-response, never a RangeError", both failing before |
| F5 | Medium | Nothing bounds a call across the endpoint list: latency is the sum of the per-endpoint timeouts | **limit** — stated at `src/adapters/rpc/fetch.ts:47-51`, pinned by `test/rpc-fetch.test.ts`'s "the timeout is per endpoint", and open as [#18](https://github.com/dnznlabs/gw44/issues/18) for M04 |
| F6 | Medium | Host-form contracts share a registrable domain, so one contract's document can set cookies every other receives, including enough to break their requests | **limit** — § What it does not defend, "Cookies across contracts"; closing it needs the base domain on the Public Suffix List |
| F7 | Medium | The root document can carry no headers at all, so it is always frameable and can set no CSP | **fixed** in `62f836b`. A root document is served `content-security-policy: frame-ancestors 'self'`; the configuration file's `"frame": "any"` omits it, no other value is accepted, and a `PIN=` build takes the default. Sub-paths are unchanged: those headers are the contract's. Covered by `test/resolve.test.ts` (the header with each setting, and its absence on a sub-path), `test/target.test.ts` (the key) and `test/e2e/multi.e2e.ts`'s "a cross-origin frame of a root document is refused by default" and "with `"frame": "any"` another origin may frame the root document" in three engines, the first failing at the parent |
| F8 | Low | The `</script` guard on the inlined boot script is case-sensitive | **fixed** in `37d19c3`. The one injection site is `tools/inline.ts`, which escapes `</script` in any case and `<!--`, and inserts nothing but backslashes. Covered by `test/inline.test.ts`, which checks the output with a ten-line state check (the repository has no HTML parser) and evaluates the escaped bundle to show it still runs; 3 of its 5 cases fail against the old expression |
| F9 | Low | The boot loop counter is unvalidated and writable by any document on the origin | **fixed** in `7fd2572`. The parser moved to `src/adapters/sw/fallback.ts` beside the other pure decisions: only `<digit>:<integer>` with a time not in the future is a counter, and anything else is the maximum, so a document can stop a reload but cannot license or loop one. Measured on the old expression: 13 of 14 values a document can write licensed a reload, including `-1:<now>`, which never reaches the maximum. Covered by `test/fallback.test.ts` |
| F10 | Low | A non-2xx RPC response body is never cancelled | **carried** — [#60](https://github.com/dnznlabs/gw44/issues/60) |
| F11 | Low | Failover keeps no memory between calls, so a dead first endpoint is paid for on every request | **limit** — the same mechanism as F5 and stated with it; ordered failover with no health tracking is § What it does not defend, "Availability of the endpoints" |
| F12 | Low | Any JSON-RPC error whose message contains "revert" stops failover and becomes a 404 | **carried** — [#61](https://github.com/dnznlabs/gw44/issues/61) |
| F13 | Low | The worker does not reserve its own path, contrary to `src/adapters/sw/config.ts:26` | **fixed** in `7baccf6`. The fetch listener answers `/gw44-sw.js` with the gateway's own 404 and no call, in every build; the browser fetches the worker's script outside the handler, so updates are unaffected. Covered by `test/e2e/pinned.e2e.ts`'s "the worker answers its own path with a 404 and no call", against a contract that does serve that path, which the parent served to the page with status 200 |
| F14 | Low | Every query string is sent to the public RPC endpoint in `eth_call` calldata | **limit** — how ERC-5219 carries parameters; now stated in § What it does not defend |
| F15 | Low | The chains file is never validated, so a malformed one reaches the bundle | **fixed** in `f94e433`. One validator, `tools/chains.ts`, used by the build and by `tools/get.ts`: chain-id keys, non-empty arrays of `https:` URLs, `http:` on loopback only, nothing else. The `__proto__` sentence of this row is **wrong** and is corrected in [`audits/2026-11-21/AUDIT.md`](audits/2026-11-21/AUDIT.md) F13 — esbuild emits the key computed and `JSON.parse` keeps it an own property, so the key check is what rejects it. Covered by `test/chains.test.ts`; measured at the parent, a file with an `http:` endpoint on a public host built clean and shipped it in the worker |
| F16 | Low | A trailing-dot hostname gives one contract a second origin, with separate storage and permissions | **carried** — [#64](https://github.com/dnznlabs/gw44/issues/64) |

### Second run, 2026-11-21

The run's twenty findings are in [`audits/2026-11-21/AUDIT.md`](audits/2026-11-21/AUDIT.md) with their severities and legs; the rows here are the ones acted on since, in the same states and under the same rule that rows are never removed.

| ID | Severity | Finding | State |
|:---|:---------|:--------|:------|
| F14 | Low | An empty `GW44_PIN` or `GW44_CONFIG` silently produces an unpinned build | **fixed** in `37d19c3`. Set but empty is an error naming the variable; unset is still the unpinned build, and `make` exports neither unless given a value. Covered by `test/build.test.ts` |
| F15 | Low | The build writes the deployable before it checks the output directory or the size gate | **fixed** in `37d19c3`. Both gates run before any file is written, so a failed build leaves the output directory as it found it. Covered by `test/build.test.ts`, whose two cases at the parent found `index.html` already replaced |
| F13 | — | Correction: a `__proto__` key in the chains file does **not** set the bundle's prototype, contrary to the 2026-11-20 run's F15 | **accepted and verified here**, with the fix in `f94e433` as F15 above describes |
| I-9 | — | An unconfigured path on a several-chain site reads `gw44: malformed URL` where it means not found (2026-11-20, informational; reproduced in [#81](https://github.com/dnznlabs/gw44/pull/81)) | **fixed** in `2531aef`. The shell reports the configured build's not-found as the worker does, `gw44: no contract at this path`, and `tools/check-site.ts` asserts that sentence. Covered by `test/e2e/multi.e2e.ts`'s "a cold visit to an unconfigured chain says no contract at this path" |

### Third run, 2026-11-21b

The run read the eight fixes of m02-t04 and graded them against a known answer written to detect a re-report. Nothing here is a re-report; these are the run's own findings, and the rows are their dispositions.

| ID | Severity | Finding | State |
|:---|:---------|:--------|:------|
| A1 | High | Several chains of one project share one origin, and `frame-ancestors 'self'` names that shared origin, so it does not stop one chain framing another's root | **limit** — roadmap decision 9 and § Trust model, reported by both legs for the third time and unchanged. The framing sentence is new and is why § What it does not defend now says what the default does and does not reach |
| A2 | Medium | Unpinned host form: every contract is a sibling subdomain of one registrable domain | **limit** — § What it does not defend, "Cookies across contracts"; closing it needs the base domain on the Public Suffix List. Repeats F6 and 2026-11-21 F3 |
| A3 | Medium → Low | The per-endpoint timeout multiplies across the list, and the validator bounds neither the endpoint count nor duplicates | **carried** — [#18](https://github.com/dnznlabs/gw44/issues/18); the stated limit, with the new half being that `parseChains` accepts an arbitrarily long list |
| A4 | Low | The chains validator admits endpoints unfit for a public deployable: credentials in the URL, an embedded API key, loopback `http:` | **carried** — [#94](https://github.com/dnznlabs/gw44/issues/94) |
| A5 | Low | The build's pre-write gate compares entry names, so a planted symlink named `index.html` is followed | **carried** — [#95](https://github.com/dnznlabs/gw44/issues/95) |
| A6 | Low | A contract whose UI is served from a sub-path has no framing rule by default | **carried** — [#96](https://github.com/dnznlabs/gw44/issues/96) |
| A7 | Low | A 16 MiB reply that is mostly nesting costs the worker hundreds of megabytes per call | **carried** — [#93](https://github.com/dnznlabs/gw44/issues/93), **and the figures were measured when the issue was filed rather than estimated**: 15.3 MiB of wire text, within the cap, allocated 443 MiB of heap and 616 MiB of RSS in 658 ms, about 29× the bytes, reproduced independently at review as +445 MiB. **Ruled at the review of [#102](https://github.com/dnznlabs/gw44/pull/102): not a stop-and-report, and `m04` with [#69](https://github.com/dnznlabs/gw44/issues/69) and [#18](https://github.com/dnznlabs/gw44/issues/18).** It resembles F3 in magnitude and not in class, because **a contract cannot cause it**: return data arrives as one hex string inside `result`, so the nesting has to be in the JSON-RPC reply itself, which only an endpoint the deployer listed can write — and such an endpoint can already choose the document. Fixed when `fetch.ts` is reopened, not accepted |
| A8 | Low | Any error message containing "revert" stops failover and becomes a 404 | **carried** — [#61](https://github.com/dnznlabs/gw44/issues/61). Repeats F12 |
| A9 | Low | A non-2xx endpoint response body is never cancelled | **carried** — [#60](https://github.com/dnznlabs/gw44/issues/60). Repeats F10 |
| A10 | Low | Without `AbortSignal.timeout` every call fails and the 502 blames the endpoints | **carried** — [#97](https://github.com/dnznlabs/gw44/issues/97) |
| A11 | Low | Nothing ties an endpoint to the chain id it is listed under | **carried** — [#98](https://github.com/dnznlabs/gw44/issues/98) |
| A12 | Info | The reserved worker path is matched on the raw pathname, so `/%67w44-sw.js` reaches the contract | **fixed** in `5abe39d`, in the same PR as the fix it qualifies: the comparison is against the decoded path as well, which is the form a contract would be asked for. `test/e2e/pinned.e2e.ts` asks for both spellings; with the raw comparison alone the encoded one is answered 200 by the contract |
| A13 | Info | The inline-boot escape is not meaning-preserving inside a `u`-flagged regular expression or `String.raw` | **carried** — [#99](https://github.com/dnznlabs/gw44/issues/99). The claim is narrowed where it is made, in `tools/inline.ts` and in the test's name, rather than left overstated |
| A14 | Info | A same-origin document can reset the reload counter, and three forced reloads inside the window misfire | **carried** — [#100](https://github.com/dnznlabs/gw44/issues/100). It qualifies #59: the guard bounds this page's own reloads and was never a defence against a document that can reload the page itself |
| A15–A18 | Info | Status 300–399 accepted against its own comment; two headers passed that cannot take effect; an endpoint compiled as written rather than as parsed; a dead pass-through in `handle` | **carried** — [#101](https://github.com/dnznlabs/gw44/issues/101) |

### Fourth run, 2026-12-13

| ID | Severity | Finding | State |
|:---|:---------|:--------|:------|
| A1 | High | Several chains of one project share one origin | **limit** — roadmap decision 9 and § Trust model, the fourth time both legs report it |
| A2 | Medium | Unpinned host form: every contract shares a registrable domain | **limit** — § What it does not defend, "Cookies across contracts"; needs the Public Suffix List (M05) |
| A3 | Low | The recipe prints the deployer's endpoint into a `cast` line unquoted, so a hostile chains file puts a command into what a visitor pastes | **fixed** in `bd5e28e`: `writeRecipe` quotes the endpoint as one POSIX shell word. Covered by `test/recipe.test.ts`'s "an endpoint is one quoted shell word, whatever it holds", with both legs' payloads and a quote |
| A4 | Low | The per-endpoint timeout multiplies across the list | **carried** — [#18](https://github.com/dnznlabs/gw44/issues/18) |
| A5 | Low | The chains validator admits loopback `http:`, credentials and keys in an endpoint, which the recipe now also prints | **carried** — [#94](https://github.com/dnznlabs/gw44/issues/94) |
| A6 | Low | A contract that serves the gateway's own shell loops the boot script's inline render without bound | **carried** — [#128](https://github.com/dnznlabs/gw44/issues/128), new |
| A7 | Low | The loopback path form shares cookies and site with every local dev server | **carried** — [#129](https://github.com/dnznlabs/gw44/issues/129), new |
| A8 | Low | Any error message containing "revert" stops failover | **carried** — [#61](https://github.com/dnznlabs/gw44/issues/61) |
| A9 | Low | A 16 MiB reply of nesting costs the worker hundreds of megabytes | **carried** — [#93](https://github.com/dnznlabs/gw44/issues/93), ruled for M04 |
| A10 | Low | A non-2xx endpoint response body is never cancelled | **carried** — [#60](https://github.com/dnznlabs/gw44/issues/60) |
| A11 | Low | The query string reaches the endpoint operator in calldata | **limit** — how ERC-5219 carries parameters; F14 of the first run |
| A12 | Info | HEAD pays a full chain read; whether its body is a network error is unresolved | **carried** — [#130](https://github.com/dnznlabs/gw44/issues/130), new |
| A13 | Info | A POST navigation from a contract page lands on the shell and counts towards A6's guard | **carried** — with A6 in [#128](https://github.com/dnznlabs/gw44/issues/128) |
| A14 | Info | What the header allowlist lets through, and one inert entry | **carried** — [#96](https://github.com/dnznlabs/gw44/issues/96) and [#101](https://github.com/dnznlabs/gw44/issues/101) |
| A15 | Info | One contract, unboundedly many origins, in the host form | **carried** — [#64](https://github.com/dnznlabs/gw44/issues/64) |

### Fifth run, 2026-12-13c

| ID | Severity | Finding | State |
|:---|:---------|:--------|:------|
| A1 | High | Several chains of one project share one origin | **limit** — roadmap decision 9 and § Trust model, the fifth time both legs report it |
| A2 | Medium | Unpinned host form: every contract shares a registrable domain | **limit** — § What it does not defend, "Cookies across contracts"; needs the Public Suffix List (M05) |
| A3 | Medium | The framing default covers `html()` only, so an ERC-5219-only contract's pages are all frameable | **carried** — [#96](https://github.com/dnznlabs/gw44/issues/96), graded Low there; this run's Medium adds that such a contract never receives the root default at all |
| A4 | Low | The per-endpoint timeout multiplies across the list | **carried** — [#18](https://github.com/dnznlabs/gw44/issues/18) |
| A5 | Low | `gw44 get` buffers a whole page before its 1 MiB cap, and follows redirects when it looks for a recipe | **fixed** in `dfbbf6d`: the page is read as a stream and refused at the cap, and a root that redirects to another origin is refused, naming it. Covered by `test/node-host.test.ts` against loopback servers; at the parent the endless page waits out the 15 s timeout and the redirect is followed |
| A6 | Low | `writeSite` follows a symlink already in the output directory | **carried** — [#95](https://github.com/dnznlabs/gw44/issues/95), now in `src/adapters/build/output.ts` |
| A7 | Low | A non-2xx endpoint response body is never cancelled | **carried** — [#60](https://github.com/dnznlabs/gw44/issues/60) |
| A8 | Low | The 16 MiB cap is per call; concurrent sub-resources multiply it | **carried** — [#69](https://github.com/dnznlabs/gw44/issues/69) and [#93](https://github.com/dnznlabs/gw44/issues/93), ruled for M04 |
| A9 | Low | RPC endpoint redirects are followed | **carried** — [#70](https://github.com/dnznlabs/gw44/issues/70) |
| A10 | Low | The chains validator admits loopback `http:` into a public build | **carried** — [#94](https://github.com/dnznlabs/gw44/issues/94) |
| A11 | Low | A contract's `content-encoding` value reaches the terminal raw under `gw44 get` | **fixed** in `a5acf3e`: the value is left out of the message, which also reached the worker's 502 body. Covered by `test/resolve.test.ts`'s "a refused content-encoding is not echoed into the error body", failing at the parent |
| A12 | Low | The reload guard's window runs from the previous attempt, so a boot cycle over 10 s never trips it | **carried** — [#142](https://github.com/dnznlabs/gw44/issues/142), new; one leg, not yet reproduced |
| A13 | Info | The query string reaches the endpoint operator in calldata | **limit** — how ERC-5219 carries parameters; F14 of the first run |
| A14 | Info | A keyed endpoint is published in the recipe and both bundles | **carried** — [#94](https://github.com/dnznlabs/gw44/issues/94) |
| A15 | Info | `--rpc __proto__=<url>` is dropped rather than refused | **fixed** in `a5acf3e`: the override is defined as an own key, so `parseChains` refuses it. Covered by `test/cli.test.ts`'s argument-mistakes case, failing at the parent |
| A16 | Info | An endpoint containing `__GW44_PINS__` changes the template's marker count | **accepted** — the build refuses it, which is the marker check working; the leg found no injection |
| A17 | Info | The deployed worker has no kill switch | **carried** — [#145](https://github.com/dnznlabs/gw44/issues/145), new; a decision for the Product Owner |

The nine informational items of the first run are in its `AUDIT.md` § 2.4, ungraded and carried so the next review can cite them. One is worth repeating here because it is the question this review most needed answered: **no route was found by which a URL reaches a contract the build did not configure**, in any of the three build shapes.

## What the review did not cover

- **The static host.** Whoever can change the three files it serves controls every origin under the gateway. Nothing in the review looks at how a host is configured, who can deploy to it, or whether it serves the bytes the build produced.
- **Whether an endpoint tells the truth.** One endpoint's answer is taken as the chain's; there is no quorum and no proof verification. A lying endpoint serving a wrong document is **known and inherent**, and the review was told so explicitly, so no leg reports it.
- **The contracts served.** They are code their owners chose, and a gateway serves what they return.
- **The browser.** Origin isolation, storage partitioning, service-worker semantics and the Public Suffix List are all assumed to work as documented.
- **The build's own dependencies.** `esbuild` and Node are trusted to compile honestly. There is no dependency scanning, no static analysis and no mutation testing — all three are out of this review's scope.
- **Everything `audits/SCOPE` excludes**, each with its reason there: the tests, the instruments that never reach a visitor, and `chains.json`.
- **The artifact.** The legs read source. Nobody disassembled `gw44-sw.js`, so where the build removes code — which it does, per build — the review reasoned about it from `tools/build.ts` and the `define` block rather than from the bytes.
- **Consistency between runs.** The 2026-11-21 run graded the same three known answers as the 2026-11-20 one, and the codex leg **regressed on two of them**: it found the accumulating timeout (#18) at Medium and the build-time parser selection (#37) correctly on the first run, and missed both on the second, with the same model, the same effort and the same prompt. The claude leg found one of those two on the first run and both on the second. That is what `audits/README.md` means by the output not being deterministic, measured rather than asserted: a finding absent from one run is not evidence the code is sound, and two runs are a floor on this method's variance rather than a ceiling.
- **Behaviour that only shows at run time, on the evidence of this run.** Of the three answers known by hand before the review, **both legs missed the one that is purely about what a browser does unprompted**: that where every path on an origin is the contract's resource, the browser's own `/favicon.ico` request becomes a chain call on every page load ([#36](https://github.com/dnznlabs/gw44/issues/36)). Both legs traced which contract each URL reaches, correctly, and neither asked what requests a browser makes without being told to. Both found the other two items. So this method's demonstrated reach is the code's logic, and a reader should not take it as evidence about the gateway's behaviour in a running browser; the browser suite in three engines is what covers that, and it found #36 in the first place.

## The reviewed commit

The review read source, and what a visitor runs is the build's output. A reader checks that the two correspond:

```
reviewed commit   cb896e6bb2e3f2db0bffa150e68e509f87191ea0
build             devbox run -- make build
```

`npx @dnzn/gw44@<version> build` writes the same files when the version's scoped files match that commit. To check, read the commit the version was published from (its provenance, read as [`docs/DEPLOY.md`](docs/DEPLOY.md) § 7 shows), then confirm `git diff cb896e6 <that commit> -- $(grep -v '^#' audits/SCOPE)` prints nothing.

**Changed since the review.** Four commits touch scoped files after `cb896e6`, each a fix reviewed in its own PR. From 0.4.0 on, that diff prints them and nothing else:

| Commit | Files | What |
|:--|:--|:--|
| `a5acf3e` | `src/core/resolve.ts`, `src/adapters/cli/cli.ts` | A11 and A15 of the fifth run: a refused content-encoding is not echoed, and `--rpc __proto__=…` is refused (#148) |
| `dfbbf6d` | `src/adapters/cli/node.ts` | A5 of the fifth run: the recipe page is capped as it streams, and a cross-origin root is refused (#149) |
| `474c1b4`, `6732c51` | `src/adapters/rpc/fetch.ts`, `src/adapters/sw/sw.ts`, `src/adapters/sw/boot.ts` | #124 and #97: the 502 names each endpoint's host and why it failed, and `AbortSignal.timeout` falls back to a timer (#152) |

The hashes below are `cb896e6`'s. Those commits move them; the next run's scope commit takes them in.

At that commit the unpinned build writes three files, and `make build` prints their hashes as it writes them:

```
9bd5a61d0c95e7930a4107ce6d5fe8560cb0b39347d058a57b245aa0b6de233e     9549  404.html
3b644432ff8a8329fc51e2bf42231ff78b9d77257b4dd073d60df3a28ad865e2     8288  gw44-sw.js
9bd5a61d0c95e7930a4107ce6d5fe8560cb0b39347d058a57b245aa0b6de233e     9549  index.html
```

A pinned or configured build has its own three hashes, which depend on the contracts and endpoints compiled in; CI builds each shape twice from one commit and compares them, so the figures above are reproducible rather than merely recorded. The per-file hashes of the reviewed **source** are in [`audits/2026-12-13c/BLIND.md`](audits/2026-12-13c/BLIND.md), which also records the hashes of the tree the legs actually read. **This section names the latest run's scope commit and is updated in the same PR as that run's disposition**; the earlier runs' commits are in their own `AUDIT.md` § 1.

## What the gateway defends

- **One contract from another, on a public host.** The public URL form gives each contract its own origin, and the path form, which shares one, is refused off loopback (`test/target.test.ts`). **A build configured with several chains of one project is the exception and shares an origin deliberately** — see § Trust model and F1 in the disposition table.
- **The pin, at build time rather than only at run time.** `targetOf` chooses between the unpinned URL parser and the configured one on `__GW44_PINNED__`, a boolean the build substitutes, so the bundler folds the branch away and each deployable carries only the parser it uses: `grep -c localhost` on `gw44-sw.js` is 1 for an unpinned build and 0 for a one-contract or several-chain build, and `pinnedTarget`'s own marker is 0 in the unpinned worker and 1 in both others. The source contains both parsers, which is why reading `src/` alone cannot show this; both legs of the 2026-11-20 review got it right from `tools/build.ts`. The guarantee is the build's, so it holds for a deployable built by `make build` from this source and says nothing about one assembled another way.
- **The RPC endpoint from the URL.** Endpoints are compiled in. Nothing in a URL can choose one, so a link cannot point a contract's origin at an attacker's node.
- **The decoder from the contract.** Every offset and length in return data is bounds-checked, and mutated inputs produce only typed errors — 20,000 per local run, **1,000,000 in CI** via `GW44_FUZZ_RUNS` (`test/abi.test.ts`).
- **Memory from a large response.** One JSON-RPC body is capped at `maxBytes`, 16 MiB by default, and the cap is enforced while reading: the stream is cancelled the moment it is exceeded, not drained first (`test/rpc-fetch.test.ts`).
- **A hung endpoint from stalling the gateway.** Each endpoint gets `timeoutMs`, 10 s by default, and it covers the body as well as the connect, so a response that stops after its headers still fails (`test/rpc-fetch.test.ts`). The bound is per endpoint: `n` endpoints can cost `n × timeoutMs`, which `createFetchRpc`'s doc comment states and a test pins.
- **A failing endpoint from being believed.** A non-2xx status fails that endpoint whatever its body contains, so a rate-limit page that happens to parse as JSON-RPC cannot be served as an answer; the next endpoint is tried. A revert is the contract's answer, not a failure, and stops the walk (`test/rpc-fetch.test.ts`).
- **The response from the contract's headers.** `request()` headers pass an allowlist; `Set-Cookie`, `Clear-Site-Data`, caching headers and values with control bytes are dropped (`test/resolve.test.ts`). Every response is `no-store` and `nosniff`.
- **A root document from being framed by another site.** `html()` returns no headers, so the gateway supplies the one the document cannot: `content-security-policy: frame-ancestors 'self'`, which leaves only the project's own pages able to frame it. Proven in three engines by a page on a second origin, with the same contract at the top level as the control (`test/e2e/multi.e2e.ts`); the header and its absence on sub-paths are in `test/resolve.test.ts`. A project may opt out with `"frame": "any"` — see § What it does not defend. **What it does not reach:** a sub-path's document, which sets its own policy ([#96](https://github.com/dnznlabs/gw44/issues/96)), and the chains of one project, which share the origin the policy names (A1, decision 9).
- **Error pages from injection.** Error bodies are `text/plain` and built from fixed strings.

## What it does not defend

- **Cookies across contracts.** Origins isolate storage and scripts, not cookies: a document can set a cookie for the base domain that sibling origins receive. Closing this needs the base domain on the Public Suffix List, which is a roadmap item and a one-way door.
- **Framing, where a project asks for it.** A root document is served `content-security-policy: frame-ancestors 'self'` by default, so only the project's own pages may frame it; a configuration file that sets `"frame": "any"` omits the header, and then any site may frame that project's page and overlay its own content on it. That is the project's decision to make for a page meant to be embedded, and the gateway does not second-guess it. A sub-path's framing headers are the contract's own, within the allowlist.
- **ERC-8244's rendering rules.** The ERC asks a client to render the document in a sandboxed frame with a default-deny policy and to mediate the wallet. A gateway serves the document as a top-level page, like any website; the wallet is the visitor's own. The origin per contract is the isolation, and it is weaker than the ERC's.
- **Which contract a site names, to `gw44 get`.** With neither `--pin` nor `--config`, the command reads the configuration a site publishes in its page and serves that site's contracts — as a browser runs the worker the same host serves. It never takes an endpoint from the page: who the chain is asked through stays the caller's list.
- **A contract's own document.** It is code its owner chose, running in its own origin. If the owner can change it, the gateway will serve the change.
- **Query parameters reaching the endpoint.** Every `?key=value` on a sub-path travels in plaintext `eth_call` calldata to the public RPC endpoint, which can log it beside the request's `Origin`. That is how ERC-5219 carries parameters, so it is inherent and not a defect, but an application must not put a secret — an invite token, an OAuth `code` — in a query string on a gateway origin (F14).
- **A document whose headers the fallback cannot honour, where there is no service worker.** The no-worker path writes a contract's bytes into a page whose real headers are the static host's, so a `content-security-policy`, `x-frame-options`, COOP, COEP, CORP, `permissions-policy` or `content-disposition` the contract set would silently not apply. Rather than honour part of what a contract asked for, **the fallback declines and shows one sentence**: a contract that sets any of those headers has no fallback in a browser without service workers, and gets one only where a worker can run. The fallback also renders **only** at the contract's root and **never inside a frame** — measured 2026-11-21, no engine reaches it in a cross-origin frame anyway. The list of headers lives in `src/adapters/sw/fallback.ts`; a header added to what the worker passes through is considered for it.
- **The forced-reload recovery, outside Chromium.** A hard reload loads the shell with the worker installed but not controlling the page, and the shell recovers by registering again and rendering the document. That recovery is proven in Chromium only, because reaching the state needs a load that is uncontrolled while a registration exists, and the only handle on it is the Chrome DevTools Protocol's `Network.setBypassServiceWorker` — a keyboard hard reload is browser chrome, which a headless page never receives, so it cannot be driven in Firefox or WebKit (#11). The code path is the same in all three engines and nothing about it is Chromium-specific; what is missing is the test, not the behaviour.
- **Availability of the endpoints.** A public RPC endpoint can rate-limit or disappear. Failover is ordered and every endpoint is tried once per call; there is no health tracking, no retry, no backoff and no racing, so a list whose first entry is slow pays that cost on every request. When no endpoint answers, the visitor gets a 502 whose body is a fixed string and carries nothing the endpoint said (`test/resolve.test.ts`).
