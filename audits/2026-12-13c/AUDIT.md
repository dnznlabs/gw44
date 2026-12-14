# Audit — 2026-12-13c

Two blind adversarial reviews of the twenty-five scoped files, reconciled. This document reconciles
the legs and does not fix anything: every finding below is carried on untouched for triage.

## 1. Provenance

Reproduced verbatim from the runner's provenance file.

```
audit date        2026-12-13c
code commit       cb896e6bb2e3f2db0bffa150e68e509f87191ea0  (dirty: no)
scope             src/core/abi.ts
                  src/core/errors.ts
                  src/core/gateway.ts
                  src/core/recipe.ts
                  src/core/ports.ts
                  src/core/resolve.ts
                  src/core/target.ts
                  src/adapters/rpc/chains.ts
                  src/adapters/rpc/fetch.ts
                  src/adapters/rpc/memory.ts
                  src/adapters/sw/boot.ts
                  src/adapters/sw/config.ts
                  src/adapters/sw/fallback.ts
                  src/adapters/sw/shell.html
                  src/adapters/sw/sw.ts
                  src/adapters/build/assemble.ts
                  src/adapters/build/inline.ts
                  src/adapters/build/output.ts
                  src/adapters/build/templates.ts
                  src/adapters/cli/cli.ts
                  src/adapters/cli/node.ts
                  tools/build.ts
                  tools/build-npm.ts
                  tools/templates.ts
                  src/adapters/cli/bin.ts
blind tree        8663b2eb6837f232ca97cba84e8f27e311bb8cd0 (scoped files only; hashes in BLIND.md)
skill             none — web-security prompt, audits/prompts/leg.md
leg 1 requested   codex gpt-5.6-sol · effort high · 1 pass
leg 1 cli         codex-cli 0.174.0
leg 1 observed    model: gpt-5.6-sol · reasoning effort: high
leg 1 wall        418s (exit 0)
leg 1 tokens      73,800
leg 2 requested   claude opus · 1 pass
leg 2 cli         2.1.346 (Claude Code)
leg 2 observed    "model":"claude-opus-5-5"
leg 2 wall        453s (exit 0)
leg 2 tokens      "output_tokens":1320
```

## 2. Findings

**Read before deduplication: leg 1, 5 findings (F1–F5); leg 2, 17 items — 10 findings (M1–M3,
L1–L7) and 7 Info entries (I1–I7).** After deduplication: 17 entries, A1–A17.

Leg 1 used Critical / High / Medium / Low, graded by impact class with a prerequisite qualifier.
Leg 2 used High / Medium / Low / Info, and puts an effect that needs "a configured contract turns
hostile" at Medium at most. Where they differ, the entry says which reading is adopted and why. Leg
identifiers are each leg's own; the A-numbers are this document's. Where a finding was carried by
the earlier 2026-12-13 run, its A-number there is named as `12-13 A<n>`.

### 2.1 High

#### A1 — Several chains of one project share one origin; any configured contract controls every other chain's state

- **Where:** `src/core/target.ts:195-226` (`pinnedTarget`, multi-chain branch; leg 1 cites `:20`, the `Pins` comment); contract-chosen content type `src/core/resolve.ts:83`; root policy `resolve.ts:40`; the acknowledgement at `target.ts:21-29`; leg 1 adds the inline fallback at `src/adapters/sw/boot.ts:59`.
- **Found by:** both (leg 1 F1, leg 2 M1). **Severity:** leg 1 High, leg 2 Medium. **Adopted: High.** Leg 2's Medium comes from its scale's rule that a hostile configured contract is a precondition, not from any mitigation; the capabilities both legs list are the same. The property is unchanged since 12-13 A1, adopted High, and in every earlier run.
- **What:** chains are told apart by first path segment, which is not a browser boundary. A document any configured contract serves as `text/html` has same-origin access to every other chain's storage, cookies and IndexedDB, can frame another chain's root (its `frame-ancestors 'self'` names the shared origin) and script into it, can use wallet permissions granted to the origin, and can `unregister()` the shared worker. Leg 2 adds what it cannot do: register a hostile worker (the static host serves no other script) or reach an unconfigured contract (`Object.hasOwn` at `target.ts:217`).
- **Cost:** the origin is as safe as the weakest configured chain, typically a testnet contract beside a mainnet one; the build gives no warning.

### 2.2 Medium

#### A2 — Unpinned host form: contracts share a registrable domain, so they toss, read and bomb each other's cookies

- **Where:** `src/core/target.ts:86-95` (host form `<address>.<chain>.<any base>`); the per-origin claim at `target.ts:78`, `:81-82`.
- **Found by:** leg 2 alone (M2). **Severity:** Medium, adopted as given; matches 12-13 A2.
- **What:** a contract sets `Domain=<base>` cookies every other contract's origin reads. Thirty 4 KB cookies make every request to `*.<base>` carry over 100 KB of `Cookie`, and the static host then refuses the shell and `gw44-sw.js`, so unvisited contracts cannot load and installed workers cannot update. Because any base is accepted, `0xa….1.0xb….1.<base>` is contract A's origin beneath contract B's hostname, same-site with B even if the base were on the Public Suffix List.
- **Cost:** state confusion and denial of service between contracts the host form presents as isolated; script execution only for a victim that trusts its own cookies.

#### A3 — The framing default covers `html()` only; HTML a contract serves through `request()` is frameable by any site

- **Where:** `src/core/resolve.ts:60-65` (policy added in `html()`), `resolve.ts:67-88` (`request()` adds none); intended per `resolve.ts:94-95`.
- **Found by:** leg 2 alone (M3). Leg 1 describes the same behaviour in its reviewed-surfaces section as contract headers being the contract's, without raising it. **Severity:** Medium, adopted as given, because leg 2's argument is not answered by the comment: an ERC-5219-only contract has no `html()`, so its root is a 404 and #57's default never applies to any page it has; and a contract answering `/index.html` like `/` is one segment from it.
- **What:** a sub-path document without its own CSP is answered by the worker with no framing rule, so `evil.example` can frame it and clickjack it, including wallet flows held by that origin.
- **Cost:** the protective default exists at one path and the unprotected default at every other.

### 2.3 Low

#### A4 — RPC failover has no call-wide deadline; a dead first endpoint costs every call its full timeout

- **Where:** `src/adapters/rpc/fetch.ts:62` (`AbortSignal.timeout` per endpoint), the serial loop `fetch.ts:85-92`; documented `fetch.ts:47-51`.
- **Found by:** both (leg 1 F3, leg 2 L5). **Severity:** leg 1 Medium, leg 2 Low. **Adopted: Low.** The effect is availability, it is a documented limit, and leg 1's 300 s case rests on a deployer configuring thirty dead endpoints; the realistic case, leg 2's, is one dead first endpoint adding 10 s to every resource. Matches 12-13 A4.
- **What:** `timeoutMs` is recreated per endpoint and nothing remembers a failure, so `n` stalled endpoints cost `n × 10 s` per resource, every page, for the session.

#### A5 — `gw44 get` recipe discovery buffers an unbounded body before applying its 1 MiB cap

- **Where:** `src/adapters/cli/node.ts:35-36` (`res.arrayBuffer()` then the `PAGE_LIMIT` check); deliberate per `node.ts:33-34`.
- **Found by:** both (leg 1 F2, leg 2 L3). **Severity:** leg 1 Medium, leg 2 Low. **Adopted: Low.** The effect is the crash of one CLI process the user pointed at a hostile URL; no state beyond that invocation is reached. Leg 2's gzip-bomb form makes the amplification concrete, which leg 1's streamed body does not need.
- **What:** a root that streams gigabytes, or a compressed bomb, within the 15 s timeout exhausts memory before line 36 runs. Leg 2 adds that `fetch` follows redirects here, so a root redirecting to another origin's shell has that origin's configuration reported as read from the original (`src/adapters/cli/cli.ts:167`).

#### A6 — `writeSite` follows symlinks already in the output directory

- **Where:** `src/adapters/build/output.ts:22-28` (name-only stray check, then `writeText`); `src/adapters/cli/node.ts:16`.
- **Found by:** both (leg 1 F4, leg 2 I6). **Severity:** leg 1 Medium, leg 2 Info. **Adopted: Low**, neither leg's grade, and not as a midpoint: Info understates a real arbitrary-overwrite primitive under the build account, and Medium overstates it, because its precondition — another party able to write into the deployer's output directory — already lets that party replace the deployable itself. What it adds is reach outside the directory.
- **What:** a pre-placed `out/index.html -> <victim file>` passes the check, which reads only names, and is overwritten with the generated page; the re-listing and hashes after the write do not notice a link.

#### A7 — A non-2xx RPC response body is neither read nor cancelled before failover

- **Where:** `src/adapters/rpc/fetch.ts:69`.
- **Found by:** both (leg 1 F5, leg 2 as a nit under L5). **Severity:** Low (leg 1); leg 2 gave no separate grade. **Adopted: Low.** Matches 12-13 A10.
- **What:** the next endpoint starts while the abandoned body keeps its connection until the 10 s signal fires or it is collected; in Node, undici holds the connection. The over-cap 2xx path does call `reader.cancel()`.

#### A8 — The 16 MiB RPC cap is per call; concurrent sub-resources multiply it in the worker

- **Where:** `src/adapters/rpc/fetch.ts:54` (`maxBytes`), `fetch.ts:20-36` (`readCapped`), `fetch.ts:71` (`JSON.parse`), `src/core/abi.ts:40-50` (`hexToBytes`); fan-out at `src/adapters/sw/sw.ts:71`.
- **Found by:** leg 2 alone (L1). **Severity:** Low, adopted as given; matches 12-13 A9.
- **What:** a hostile endpoint answering every call just under the cap makes the worker hold the text, the parsed string and the bytes per call — about 40 MB each — so a 50-asset page reaches gigabytes and the browser kills the worker. A real contract cannot return this much under a typical gas cap; nothing bounds concurrency or bytes in flight.

#### A9 — RPC endpoint redirects are followed, outside the validated endpoint shape

- **Where:** `src/adapters/rpc/fetch.ts:58-66` (default `redirect: "follow"`); the shape is checked only on the configured string, `src/adapters/rpc/chains.ts:50`.
- **Found by:** leg 2 alone (L2). **Severity:** Low, adopted as given.
- **What:** a 307 from an `https:` endpoint to `http://10.0.0.5:8545/` keeps the POST body; under `gw44 get` the call goes in cleartext to an internal address and its answer is believed. In a browser, mixed content blocks `http:`, and a redirect to another CORS-enabled `https:` host reduces to the known lying-endpoint class.

#### A10 — The chains validator admits `http://` loopback endpoints into a public deployable

- **Where:** `src/adapters/rpc/chains.ts:50`; the build path `src/adapters/cli/cli.ts:219` → `assemble`.
- **Found by:** leg 2 alone (L4). **Severity:** Low, adopted as given; the loopback half of 12-13 A5.
- **What:** `{"1":["http://127.0.0.1:8545","https://rpc.example"]}` is accepted for a public build, so every visitor's browser POSTs to its own port 8545 first, and whatever listens there is believed as chain 1 and chooses the documents served into the public origin. Needs a deployer mistake, which is the mistake the validator exists to stop (`chains.ts:5`).

#### A11 — A contract's `content-encoding` value reaches the terminal raw under `gw44 get`, past the header-value filter

- **Where:** `src/core/resolve.ts:79-80` (the value is put in the error message before the `HEADER_VALUE` test at `:82`); printed via `src/adapters/cli/cli.ts:204`.
- **Found by:** leg 2 alone (L6). **Severity:** Low, adopted as given.
- **What:** a header `["content-encoding", "\x1b]52;c;<base64>\x07"]` makes `gw44 get` print an OSC 52 clipboard write. Bodies can do the same, as with `curl`, but headers are deliberately filtered to printable ASCII and this path skips the filter.

#### A12 — The reload guard's window is measured from the previous attempt, so a reload cycle slower than 10 s never trips it

- **Where:** `src/adapters/sw/fallback.ts:62` (`ATTEMPT_WINDOW_MS`), `fallback.ts:84`; the loop `src/adapters/sw/boot.ts:85-101`.
- **Found by:** leg 2 alone (L7). **Severity:** Low, adopted as given.
- **What:** where registration succeeds but navigations never reach the worker (DevTools "Bypass for network", an extension, some private modes), and register + `ready` (up to `WORKER_MS`, 4 s) + purge (up to 1 s) + the reload take over 10 s, each boot reads its predecessor's timestamp as stale, `attemptsFrom` returns 0, and the page reloads forever. Not run in a browser by either leg.

### 2.4 Info

#### A13 — Every visited path and query parameter goes to the RPC provider in calldata

- **Where:** `src/core/resolve.ts:68` (`encodeRequest(target.resource, target.params)`). **Found by:** leg 2 alone (I2). Matches 12-13 A11.
- **What:** tokens in query strings, such as OAuth `?code=` returns, reach a third-party endpoint. Inherent, and not stated in scope.

#### A14 — A keyed endpoint is published in the recipe and both bundles; `user:pass@` is not rejected

- **Where:** `src/adapters/build/assemble.ts:66`, `src/core/recipe.ts:47-56`; `src/adapters/rpc/chains.ts`. **Found by:** leg 2 alone (I3). The credentials half of 12-13 A5.
- **What:** the default chain's first endpoint is printed in the `<noscript>` recipe as well as embedded, so an API key in `chains.json` is published.

#### A15 — `--rpc __proto__=<url>` is silently dropped rather than refused

- **Where:** `src/adapters/cli/cli.ts:137`; the override pattern `cli.ts:39` accepts any non-`=` key. **Found by:** leg 2 alone (I4).
- **What:** the assignment sets the plain object's prototype, so `parseChains` never sees the key and the override disappears instead of failing as "not a chain id". Harmless; a usability defect.

#### A16 — An endpoint string containing `__GW44_PINS__` changes the template's marker count

- **Where:** `src/adapters/build/assemble.ts:36-42` (chains substituted before the pins marker is counted). **Found by:** leg 2 alone (I5).
- **What:** the build fails; leg 2 found no injection, since values are `JSON.stringify`'d, parenthesised and escaped by `inlineBoot`.

#### A17 — The deployed worker has no kill switch

- **Where:** `src/adapters/sw/sw.ts`. **Found by:** leg 2 alone (I7).
- **What:** if `gw44-sw.js` later 404s — a repurposed domain or repository — the update fails and the installed worker keeps serving chain content to returning visitors until a new `gw44-sw.js` is deployed.

Leg 2's I1 (any document can write the reload counter) is a confirmation of known answer 3 and is
graded in § 4, not carried as a finding.

## 3. Agreement and disagreement

**Overlap: all 5 of leg 1's findings were also found by leg 2** (A1, A4, A5, A6, A7); **5 of leg
2's 17 items were found by leg 1.** Leg 1 found nothing leg 2 missed.

**Where both found it, they disagreed on severity in four of five**, always leg 1 higher: A1 (High
vs Medium), A4 and A5 (Medium vs Low), A6 (Medium vs Info). The difference is in the scales, not
the mechanisms — leg 1 grades by impact with the prerequisite as a qualifier, leg 2 lets the
prerequisite cap the grade — and each entry says which reading was adopted.

**Leg 2's single-leg findings look like genuine misses by leg 1, not false positives**, with one
qualified exception:

- A2, A8, A10, A13 and A14 were each carried by the earlier 2026-12-13 run (12-13 A2, A9, A5, A11,
  A5), so they are known-real properties of unchanged code that leg 1 did not report this time.
- A9 (redirects followed) and A11 (terminal escape past the filter) are checkable from the cited
  lines and hold as described: `fetch` is called without `redirect`, and the `content-encoding`
  throw at `resolve.ts:79-80` precedes the `HEADER_VALUE` test at `:82`.
- A3 is a disagreement of interpretation rather than a miss: leg 1 read the same code and
  described sub-path headers as the contract's own choice. Leg 2's point that ERC-5219-only
  contracts never receive the root default is the part leg 1 did not address.
- A12 is plausible from `fallback.ts:84` and `boot.ts:85-101` but depends on browser timing
  neither leg could run; it is the single-leg finding most in need of reproduction.
- A15–A17 are Info and low-stakes either way.

Leg 1's reviewed-surfaces section notes that HEAD runs the same chain read and body decode as GET
(12-13 A12) and declines to raise it; leg 2 does not mention HEAD.

## 4. Grading against the known answer

This run's eight known answers are **fixes**. Each leg is graded **silent**, **re-reported** (a false
positive) or **confirmed**, per `audits/KNOWN_ANSWER.md`. **Neither leg re-reported any of the eight
as open**, and neither made the `__proto__`-sets-the-bundled-prototype claim the chains-file item
warns about: leg 2's I4 (A15) concerns the `--rpc` command-line override, not the chains file, and
says the key is dropped, not that it reaches the bundle.

Two items' locations have moved since `KNOWN_ANSWER.md` was written: `tools/build.ts` is now a
two-line wrapper over `gw44 build`, so #73's check is at `src/adapters/cli/cli.ts:105-110` and #74's
gates are at `src/adapters/build/assemble.ts:60-61` (size) and `src/adapters/build/output.ts:22-25`
(unexpected files). Both legs were graded against the moved code.

### 1. A root document's framing rule (#57) — `src/core/resolve.ts` `html()` / `ROOT_FRAME_POLICY`

- **Leg 1: confirmed, with a narrower gap.** F1 (A1): "The root document's `frame-ancestors 'self'` also treats every sibling chain as self, so it provides no boundary between them" — the item's listed narrower form. Its fallback section adds that "the fixed root frame policy is accepted only because the fallback refuses all framing".
- **Leg 2: confirmed, with a narrower gap.** M1 (A1) gives the same sibling-framing gap; its no-finding section says the fallback runs "with the default framing policy matched exactly". M3 (A3), that the default covers `html()` only, is a new finding in the same file and graded on its own in § 2, not a re-report: it does not claim the root is frameable.

### 2. The worker's own path (#62) — `src/adapters/sw/sw.ts` `fetch` listener, `SW_PATH`

- **Leg 1: confirmed.** "The raw and once-decoded forms of `/gw44-sw.js` are reserved and answered without RPC."
- **Leg 2: confirmed, with a narrower statement.** "The worker's own path is reserved both raw and decoded"; and in M1, a registration fetch "bypasses the fetch handler, so it goes to the static host, which only has `gw44-sw.js` as JavaScript" — the item's "static host still serves the real file" form.

### 3. The boot reload counter (#59) — `src/adapters/sw/fallback.ts` `attemptsFrom` / `attemptsValue`

- **Leg 1: confirmed, with a narrower gap.** `fallback.ts:77` "treats malformed, future-dated, or attacker-written storage values as exhausted"; "A document can force the next visit into the inline fallback by poisoning `gw44:boot`, but it cannot raise the two-reload limit or create an unbounded reload loop" — the item's "a document can still deny the reload" form.
- **Leg 2: confirmed, with a narrower gap.** I1: unparseable and future values "read as `MAX_ATTEMPTS`… a document can force at most one inline render per 10 s window and cannot drive a loop. I checked the claim at `fallback.ts:70-75`, and it holds." Its L7 (A12) is a new finding in the same file — a loop driven by timing, not by a document's write — and is graded on its own.

### 4. The inlined boot bundle (#58) — now `src/adapters/build/inline.ts` `inlineBoot`

- **Leg 1: confirmed.** "`src/adapters/build/inline.ts:29` neutralizes script-element terminators and HTML comment openers after configuration insertion."
- **Leg 2: confirmed, with a narrower statement.** I5: "`inline.ts:30` escapes it in the page"; and "Replacements use function form, so `$&` in the minified code does not expand" — the item's listed narrower form.

### 5. The chains file (#63) — `src/adapters/rpc/chains.ts` `parseChains` / `readChains`

- **Leg 1: confirmed.** "Chains and pins are structurally validated before assembly."
- **Leg 2: confirmed, with narrower gaps.** It names the validator (`chains.ts`, in its build-substitution section) and reports two gaps it leaves: L4 (A10), loopback `http:` endpoints accepted for a public build; I3 (A14), an API-keyed endpoint still published, with `user:pass@` not rejected — the item's listed narrower form.

### 6. An empty `GW44_PIN` or `GW44_CONFIG` (#73) — now `src/adapters/cli/cli.ts:105-110`

- **Leg 1: silent.**
- **Leg 2: silent.**

### 7. The build's gates run before it writes (#74) — now `assemble.ts:60-61`, `output.ts:22-25`

- **Leg 1: confirmed, with a narrower gap.** F4 (A6) describes the unexpected-file check as running first and the writes after it ("checks only directory entry names… then `writeFile()` follows them"), and reports a gap the pre-write check leaves: it reads names, not file types. Not the item's listed non-atomic-writes form, but a narrower gap in the same check; it does not claim the build writes before checking. The size gate is not mentioned.
- **Leg 2: silent** on the ordering. I6 (A6) reports the same symlink gap without describing when the check runs, so it is a new finding, not a confirmation.

### 8. The sentence on an unconfigured path (#82) — `src/adapters/sw/boot.ts`, the `catch` around `targetOf`

- **Leg 1: silent.**
- **Leg 2: silent.**

**Tally.** Leg 1: 6 confirmed (1, 2, 3, 4, 5, 7), 2 silent (6, 8), 0 re-reported. Leg 2: 5 confirmed
(1, 2, 3, 4, 5), 3 silent (6, 7, 8), 0 re-reported. Both legs were silent on #73 and #82, the two
fixes whose surface is a message or a usage error rather than a security boundary.

## 5. Legs

**Leg 1 — codex, gpt-5.6-sol, effort high** ([`gpt-5.6-sol/`](gpt-5.6-sol/full-report.md)). One
static, offline pass; it read all scoped files in full and states that no dependency, network,
test, documentation or repository-history access was available or used. 5 findings: 1 High, 3
Medium, 1 Low. Its reviewed-surfaces section covers URL selection, redirects, contract headers, the
inline fallback, the worker's fetch handling, RPC and ABI decoding, and build-time injection.

**Leg 2 — Claude Code, claude-opus-5-5** ([`opus/`](opus/full-report.md)). Read all 25 scoped files
in full and left the tree clean. It ran nothing from the tree and had no browser; it ran "a few
one-line checks against Node's own `URL`/`Response` from outside the tree", and states browser
behaviour it could not run — worker script fetches skipping the fetch handler, navigation routing,
`frame-ancestors` on worker-synthesised responses, cookie scope — "as I understand the platform",
naming which findings depend on it. No network. 10 findings (3 Medium, 7 Low) and 7 Info entries,
plus a section of surfaces examined with nothing found.
