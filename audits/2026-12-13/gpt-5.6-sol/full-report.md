# Independent security review

## Severity scale

- **Critical:** direct, broadly exploitable compromise with little or no prerequisite.
- **High:** compromise of another trust boundary, persistent execution, or sensitive user authority.
- **Medium:** meaningful compromise or denial of service requiring a configured malicious component, user action, or another substantial prerequisite.
- **Low:** bounded availability or hardening defect with limited impact.

## Findings

### F1 — High — Multi-chain builds give every configured contract the same browser principal

**Location:** `src/core/target.ts:195`

`pinnedTarget()` distinguishes contracts only with the first path segment. Paths are not browser security boundaries, so HTML/JavaScript from any configured chain receives the same origin as every other chain. It can read or corrupt shared `localStorage`, `sessionStorage`, IndexedDB and Cache Storage; access same-origin windows and frames; reuse origin-scoped browser or wallet permissions; and unregister the root service worker. The root page's `frame-ancestors 'self'` policy also permits framing by a sibling chain because that sibling is “self”. A compromised contract on the least-secure configured chain therefore gains browser authority previously established by a different contract on the origin.

**One-line reproduction:** Configure chains 1 and 2, let `/2/` store a secret and authorize a wallet, then make chain 1's `html()` return a script that reads that storage, calls the injected wallet provider and runs `navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()))` when `/1/` is visited.

### F2 — Medium — Unpinned contract origins can poison cookies for sibling contracts and the parent host

**Location:** `src/core/target.ts:91`

The host form isolates contracts by origin, but every arbitrary contract is still hosted below the same parent domain. A script served as active HTML can set a `Domain` cookie for the base gateway host (or another non-public-suffix ancestor), after which browsers send that cookie to sibling contract origins and the parent. This permits cookie tossing, cross-contract state corruption, and interference with other applications on the parent domain even though SOP separates their DOM and storage. Blocking contract-supplied `Set-Cookie` headers does not prevent `document.cookie` from doing this.

**One-line reproduction:** From HTML at `0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.1.gateway.example`, run `document.cookie = "session=attacker; Domain=gateway.example; Path=/"`, then visit `0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.1.gateway.example` and observe the shared cookie.

### F3 — Medium — A validated RPC URL becomes an unquoted shell-command injection in the published recipe

**Location:** `src/core/recipe.ts:48`

`parseChains()` accepts any string that `new URL()` parses as HTTPS, retains the original string, and `writeRecipe()` interpolates it unquoted after `--rpc-url`. HTML escaping protects the page parser, not a shell command copied from the rendered `<pre>` or source. Shell metacharacters, whitespace and fragments accepted inside a URL can therefore append commands to the advertised `cast` invocation. The build does not execute the payload, but it publishes it as a command for operators to run.

**One-line reproduction:** Build with a default endpoint of `https://rpc.example/; touch /tmp/gw44-proof #`, then copy and run the generated `cast call ... --rpc-url ...` recipe; the shell executes `touch /tmp/gw44-proof`.

### F4 — Medium — Sequential per-endpoint timeouts permit multiplicative request hangs

**Location:** `src/adapters/rpc/fetch.ts:85`

The ten-second timeout is recreated for each endpoint and there is no deadline for the RPC call as a whole. Because endpoints are awaited in configured order, every dead or deliberately slow endpoint adds a full timeout before the next is attempted. A degraded or hostile prefix of the endpoint list delays every document and subresource call by `N × timeoutMs`; concurrent subresources multiply the outstanding work and can leave the gateway unusable long before failover finishes.

**One-line reproduction:** Configure four endpoints that accept a connection but never return response headers, then request any contract resource; the 502 arrives only after about 40 seconds.

### F5 — Low — Non-success RPC responses are abandoned without cancelling their bodies

**Location:** `src/adapters/rpc/fetch.ts:69`

Once headers reveal a non-2xx status, `callOne()` throws without reading or cancelling `res.body`. Failover begins while the rejected endpoint may continue streaming, consuming a connection and bandwidth until the fetch timeout, garbage collection, or browser cleanup releases it. Repeated gateway requests can accumulate these abandoned streams alongside calls to later endpoints.

**One-line reproduction:** Make the first endpoint return `HTTP 500` immediately and stream an endless body while the second endpoint answers normally, then issue many same-origin resource requests and observe the first endpoint's bodies remain active during failover.

### F6 — Low — HEAD requests are intercepted with body-bearing synthetic responses

**Location:** `src/adapters/sw/sw.ts:52`

The fetch listener deliberately intercepts HEAD, but `handle()` does not receive the method and `toResponse()` supplies the contract body for ordinary 200 responses. Service-worker response handling rejects a body-bearing response to a HEAD request as a network error, so the advertised read method is unavailable even though it still incurs the RPC call.

**One-line reproduction:** With the worker controlling the page and a contract resource returning status 200 plus a body, run `fetch('/asset.js', { method: 'HEAD' })`; the intercepted request fails instead of returning headers.

## Reviewed surface conclusions

- **Contract selection and redirects:** Unpinned builds ship `parseTarget()` and intentionally accept any valid address on a configured chain in either the address/chain hostname form or the loopback-only path form. One-contract builds ship the pinned branch, ignore the hostname, and treat every non-root path as that contract's resource. Multi-chain builds only select an own configured chain key from the decoded first segment; other segments return 404 without an RPC call. The build-time boolean makes the unused parser dead code. Percent-encoded segments do not provide a path to an unconfigured contract. Redirects are constructed from validated numeric chain keys or a URL pathname beginning with `/`; they preserve the query, remain on-origin, and the boot redirect explicitly carries the fragment.
- **Contract-controlled responses and inline rendering:** Non-root contracts can select status 200–599, an allowlisted header set with control characters rejected from values, and arbitrary content types. Active HTML, JavaScript and SVG execute with the selected gateway origin's authority; F1 and F2 describe the boundary consequences. Root bytes are always served as UTF-8 HTML with fixed headers. The no-worker path writes those bytes into the live top-level document, so its scripts execute immediately with full origin authority. The session-storage counter is mutable by that document and is therefore a loop-suppression mechanism, not a security boundary.
- **Worker routing:** The listener leaves cross-origin traffic and methods other than GET/HEAD to the network, reserves both raw and once-decoded forms of `/gw44-sw.js`, and lets unpinned URLs that name no contract fall through to the static host. F6 covers HEAD handling.
- **RPC and ABI handling:** RPC bodies are capped at 16 MiB and body reads remain under the per-endpoint abort signal; F4 and F5 cover the remaining lifetime issues. ABI words are restricted to safe 48-bit integers, every word/string access is bounds-checked, header count and aggregate decoded header bytes are capped, and loops are bounded; no input-directed out-of-bounds read or unbounded claimed-length allocation was found.
- **Build substitution:** Chain ids, addresses, framing mode and endpoint schemes are validated; JSON serialization used by esbuild prevents direct JavaScript-source injection, and the inline-script transform neutralizes HTML script termination sequences in the generated boot bundle. F3 covers the command context that does not receive equivalent quoting.
