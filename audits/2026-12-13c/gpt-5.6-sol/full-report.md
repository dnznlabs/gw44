# Independent security review

Review mode: static and offline, as required. All scoped files were read in full. No dependency, network, test, documentation, or repository-history access was available or used.

## Severity scale

- **Critical:** direct, broadly exploitable compromise of users or deployment infrastructure without a meaningful prerequisite.
- **High:** compromise of a configured application's security boundary, sensitive browser authority, or sibling application.
- **Medium:** material availability, resource-exhaustion, or local file-integrity impact with a realistic prerequisite.
- **Low:** constrained impact, substantial prerequisites, or defense-in-depth failure.

## Findings

### F1 — High — Every contract in a multi-chain build is the same browser security principal

**Location:** `src/core/target.ts:20`

A multi-chain build distinguishes contracts only by the first path segment. Paths do not create browser isolation: documents from every configured contract have the same origin and therefore the same DOM authority, local/session storage, IndexedDB, cookies, BroadcastChannel namespace, service-worker registration visibility, and origin-scoped wallet permissions. A malicious or compromised contract on one configured chain can read and modify sibling-chain state, inspect or rewrite sibling windows it opens, unregister the shared gateway worker, and use wallet permissions previously granted while the user was visiting another configured chain. The root document's `frame-ancestors 'self'` also treats every sibling chain as self, so it provides no boundary between them. Contract-selected `text/html` or JavaScript-capable resources make this authority directly usable; the inline fallback at `src/adapters/sw/boot.ts:59` likewise executes root HTML in that shared origin.

**One-line reproduction:** configure chains `1` and `2`, have chain 1's `html()` return `<script>localStorage.setItem('owned','1');open('/2/').document.body.textContent='replaced';ethereum.request({method:'eth_accounts'})</script>`, then visit `/1/` after granting the origin wallet access from `/2/`.

### F2 — Medium — The CLI's advertised page-size cap is applied only after unbounded buffering

**Location:** `src/adapters/cli/node.ts:35`

`fetchText()` calls `res.arrayBuffer()` before comparing the result with `PAGE_LIMIT`. A remote origin therefore controls the allocation size, and the 1 MiB check cannot prevent memory exhaustion. The 15-second timeout bounds elapsed time, not bytes received; a fast or local endpoint can deliver enough data in that window to terminate the CLI process. This path is reached when `gw44 get` is given a URL that names no contract and the CLI fetches the origin root looking for a published recipe.

**One-line reproduction:** run `gw44 get https://attacker.example/not-a-target` against a root response that streams a multi-gigabyte body within 15 seconds; the process buffers it before reporting that it exceeds 1 MiB.

### F3 — Medium — RPC failover has no call-wide deadline

**Location:** `src/adapters/rpc/fetch.ts:47`

The ten-second timeout is recreated for every endpoint and endpoints are awaited serially at `src/adapters/rpc/fetch.ts:85`. A build can contain enough short endpoint URLs to fit under the 16 KiB worker limit while still turning one resource request into minutes of waiting. Concurrent page subresources multiply the pending requests and memory/socket pressure in the visitor's browser. A dead or hostile endpoint earlier in the ordered list imposes its full delay on every request even when a healthy endpoint follows it.

**One-line reproduction:** build chain `1` with 30 endpoints that accept a connection but never answer followed by one healthy endpoint, then request any resource; resolution can take about 300 seconds before reaching the healthy endpoint.

### F4 — Medium — Site generation follows attacker-prepared output symlinks

**Location:** `src/adapters/build/output.ts:22`

`writeSite()` checks only directory entry names. Existing entries named `404.html`, `gw44-sw.js`, and `index.html` are accepted regardless of file type, then `writeFile()` follows them at `src/adapters/build/output.ts:27`. A user or CI job building into a directory writable by another party can consequently overwrite arbitrary files accessible to the build account with generated page or worker content. The second directory listing and hashes occur after the overwrite and do not detect that an entry is a symlink.

**One-line reproduction:** pre-create `out/index.html` as a symlink to a victim-owned writable file and ordinary `out/404.html` and `out/gw44-sw.js`, then run `gw44 build --out out`; the symlink target is overwritten.

### F5 — Low — Non-2xx RPC response bodies are not released before failover

**Location:** `src/adapters/rpc/fetch.ts:69`

After receiving non-2xx headers, `callOne()` throws without reading or cancelling `res.body`. The caller immediately starts the next endpoint, while the prior response can retain a connection and continue delivering bytes until the abort signal fires or the runtime reclaims it. Repeated calls can therefore accumulate abandoned response streams for up to the per-endpoint timeout. Over-limit 2xx responses explicitly call `reader.cancel()`; non-2xx responses need the same release discipline.

**One-line reproduction:** make the first endpoint return `HTTP 500` headers immediately and then an endless chunked body, put a healthy endpoint second, and issue concurrent resource requests; each failover leaves the first body active until abort or reclamation.

## Reviewed security surfaces

### URL-to-contract selection

`src/adapters/sw/config.ts:25` is folded into separate pinned and unpinned template pairs by `tools/templates.ts:23`; the marker-count checks in `src/adapters/build/assemble.ts:36` prevent a mismatched template from silently retaining an unresolved or duplicate configuration. An unpinned worker ships `parseTarget`: host form intentionally permits any address on a configured chain at `<address>.<chain>.<base>`, and path form permits any address only on loopback. A one-contract pinned build ignores the hostname and treats every decoded path segment as that configured contract's resource. A multi-chain pinned build selects only an own key of `pins.contracts` after one percent-decoding pass; an unknown first segment fails before RPC. Percent-encoded chain digits select the same configured key, encoded slashes remain data inside a segment, and no pinned URL path supplies an address. I found no URL that escapes the compiled pin set.

### Redirect construction

The loopback path-form slash redirect at `src/core/target.ts:103` reuses the request pathname and query but can only be reached after the leading chain and address segments validate. Multi-chain redirects at `src/core/target.ts:208` and `src/core/target.ts:220` construct a root-relative path from validated configured chain IDs. They preserve the query, cannot become scheme-relative, and cannot leave the origin or configured prefix. HTTP redirects leave fragments to normal URL behavior; the first-load scripted redirect explicitly appends `location.hash` at `src/adapters/sw/boot.ts:77`.

### Contract status, headers, and content type

`src/core/resolve.ts:71` accepts statuses 200 through 599 and removes bodies for 204, 205, and 304. Contract headers are limited to content type/language/disposition, CSP, referrer and permissions policy, COOP/COEP/CORP, ACAO, and X-Frame-Options; values must be tab or printable ASCII, while cache control and `nosniff` are fixed by the gateway. `Location`, cookies, clear-site-data, service-worker scope, and content encoding other than identity do not pass. A contract may deliberately select `text/html`, JavaScript, CSS, SVG, or another active type, so its bytes execute according to the request context rather than the path extension. That is contained by the per-contract origin in host-form deployments and is the direct exploitation mechanism for F1 in multi-chain deployments.

### Inline fallback and reload guard

`src/adapters/sw/boot.ts:59` replaces the live document with contract-selected root HTML, so scripts in those bytes execute with the page origin's full authority. The fallback is limited to a top-level root target and refuses response policies it cannot honor; the fixed root frame policy is accepted only because the fallback refuses all framing. `src/adapters/sw/fallback.ts:77` treats malformed, future-dated, or attacker-written storage values as exhausted rather than fresh. A document can force the next visit into the inline fallback by poisoning `gw44:boot`, but it cannot raise the two-reload limit or create an unbounded reload loop. In a multi-chain build, forcing a sibling into fallback is another consequence of F1's shared storage.

### Service-worker fetch handling

`src/adapters/sw/sw.ts:48` intercepts only same-origin GET and HEAD requests whose URL names a contract. Cross-origin traffic and methods other than GET/HEAD go to the network; unnamed unpinned URLs are left to the static host. The raw and once-decoded forms of `/gw44-sw.js` are reserved and answered without RPC. Pinned builds name every non-reserved path; multi-chain builds answer unknown prefixes with a local error before RPC. HEAD currently performs the same chain read and body decode as GET, but this does not cross an additional trust boundary beyond a requester already able to issue GET.

### JSON-RPC and ABI decoding

The RPC adapter caps a 2xx response stream at 16 MiB and cancels it on overflow. Each endpoint is tried in configuration order, with F3 and F5 applying. The known ability of an endpoint to return false contract data was excluded from this review as directed. In `src/core/abi.ts:108`, attacker-controlled words are limited to 48 bits and every word, offset, and byte slice is checked against the actual buffer before use. Header count is capped at 64 and decoded header text at 16 KiB before string copies. I found no out-of-bounds read, claimed-length allocation, or unbounded decoder loop.

### Build-time injection

Chains and pins are structurally validated before assembly. `src/adapters/build/assemble.ts:36` substitutes parenthesized `JSON.stringify` output rather than source text, and `src/adapters/build/inline.ts:29` neutralizes script-element terminators and HTML comment openers after configuration insertion. Recipe JSON escapes `<`; human-readable recipe text HTML-escapes markup and single-quotes the endpoint for a POSIX shell. I found no configuration value that becomes executable build output. Filesystem handling remains vulnerable to F4.
