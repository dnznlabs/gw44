# gw44 gateway — adversarial review, opus leg

## What this leg could and could not do

- I read all 25 scoped files in full. The tree was left as I found it (`git status` clean before and after).
- I ran nothing from the tree. It has no `package.json`, dependencies or tests, and I had no browser. I ran a
  few one-line checks against Node's own `URL`/`Response` from outside the tree. The results are quoted
  where they back a claim.
- Browser behaviour I could not run is stated as I understand the platform: service-worker script fetches
  skip the fetch handler, navigations route to the destination's worker, frame-ancestors applies to
  worker-synthesised responses, and cookie scope is the registrable domain. Where a finding depends on one
  of these, it says so.
- No network was used.

## Severity scale

| Level | Meaning |
|---|---|
| **High** | A stranger, or a contract the build did not intend to trust, can run script in, or read state from, an origin or document they should not reach, with no extra precondition beyond visiting. |
| **Medium** | Same class of effect, but it needs a precondition the project does not control: a configured contract turns hostile, a visitor has visited a hostile contract, or a contract serves HTML at a sub-path. Also: a protection the project added deliberately that can be routinely bypassed. |
| **Low** | Availability, resource exhaustion, an endpoint stepping outside its validated shape, or a deployer-side foot-gun with a real but narrow effect. |
| **Info** | Correct as written but worth recording for the rollup: design consequences, or claims I checked and found to hold. |

---

## Findings

### M1 — Several chains of one project share one origin: any configured contract owns the others' state, wallet grants and DOM  — **Medium**

- **Where:** `src/core/target.ts:195-226` (`pinnedTarget`, multi-chain branch). `src/core/resolve.ts:83` (the contract's
  `content-type` is passed through). `src/core/resolve.ts:40` (`frame-ancestors 'self'`, where `'self'` is the shared
  origin). The design note is at `src/core/target.ts:21-29`.
- **Reproduction:** take a `gw44.json` of `{"default":"1","contracts":{"1":"0xA…","11155111":"0xB…"}}`. Contract `0xB` (the
  testnet one, upgradeable or owned by a hot key) has `request(["x"],[])` return `(200, "<script>…</script>", [["content-type","text/html"]])`.
  A visitor who is sent to `https://site/11155111/x` runs `0xB`'s script in the origin the chain-1 app uses. From there:
  - `localStorage`, `IndexedDB` and `document.cookie` of the chain-1 app can be read and written.
  - `window.ethereum.request({method:"eth_accounts"})` returns the accounts the visitor granted to that origin, with no
    prompt. Transaction prompts appear under the trusted origin's name.
  - `<iframe src="/1/">` is allowed by the root's `frame-ancestors 'self'`. Being same-origin, it gives full DOM control
    of the chain-1 document.
  - `fetch("/1/…")` reads chain 1's resources through the worker.
  - `navigator.serviceWorker.getRegistrations()` lets it unregister the gateway's worker for every chain.
- **What it does not allow:** it cannot install a hostile worker. A registration script fetch bypasses the fetch handler,
  so it goes to the static host, which only has `gw44-sw.js` as JavaScript. Every other path is the HTML `404.html` and
  fails the MIME check. It also cannot reach an unconfigured contract: `Object.hasOwn` at `target.ts:217` holds.
- **Why Medium and not Info:** the comment says this already. But nothing in the code limits it. The trust of the whole origin
  is the minimum over all configured contracts, including testnet ones, and the build gives no warning when chains of
  different value are mixed.

### M2 — Unpinned host form: cookies are scoped to the site, not the origin, so contracts read, plant and bomb each other's cookies  — **Medium**

- **Where:** `src/core/target.ts:86-95` (host form `<address>.<chain>.<any base>`). The claim "every contract its own
  origin" is at `target.ts:78` and `target.ts:81-82`.
- **Reproduction (cross-read and plant):** contract `0xA` on chain 1, served at `https://0xa….1.gw.example/`, runs
  `document.cookie = "session=attacker; Domain=gw.example; Path=/"`. The document of contract `0xB`, at
  `https://0xb….1.gw.example/`, sees `session=attacker` in `document.cookie`. Likewise, any cookie B sets with
  `Domain=gw.example` is readable by A. This is cookie tossing between contracts the host form presents as isolated.
- **Reproduction (cookie bomb):** A sets about 30 cookies of 4 KB each with `Domain=gw.example`. Every later request this
  visitor makes to any `*.gw.example` host carries more than 100 KB of `Cookie` header. The static host then refuses the
  boot page and `gw44-sw.js` with a 400/431. So every contract on the gateway that this visitor has not visited yet
  cannot be loaded, and installed workers can no longer update.
- **The nested-base aggravation:** `parseTarget` accepts any base, so `0xa….1.0xb….1.gw.example` is contract A's origin,
  and it sits underneath contract B's hostname. That makes it same-site with B even if `gw.example` were added to the
  Public Suffix List, which is the usual fix. A can then set `Domain=0xb….1.gw.example` cookies that B reads. Node shows
  the hostname is accepted as is: `new URL("http://0xaa.1.0xbb.1.localhost/").hostname` gives `0xaa.1.0xbb.1.localhost`.
  Whether this is reachable over https depends on the host's wildcard certificate. It always is on `*.localhost`.
- **Effect class:** state confusion and denial of service between contracts. It reaches script execution only for a
  victim app that trusts its own cookies.

### M3 — The framing protection covers `html()` only: any HTML a contract serves through `request()` can be framed by any site  — **Medium**

- **Where:** `src/core/resolve.ts:60-65` adds `frame-ancestors 'self'` in `html()` only. `src/core/resolve.ts:67-88` adds
  nothing for `request()`. The comment at `resolve.ts:94-95` says this is intended.
- **Reproduction:** an ERC-5219 contract whose `request(["index.html"],[])` returns `(200, <app>, [["content-type","text/html"]])`
  with no CSP header. `evil.example` embeds `<iframe src="https://0xa….1.gw.example/index.html">`. The navigation is
  answered by the gateway's worker without a framing rule, so the dapp is framed and can be clickjacked. That includes
  wallet flows, because the framed document's origin holds the visitor's wallet grant.
- **Why it matters beyond "the contract's choice":** an ERC-5219-only contract has no `html()`. Its root is a 404 and
  every page it has is a sub-path. For those contracts the #57 protection never applies. For contracts that answer
  `/index.html` the same as `/`, the protection is one path segment away from bypassed. The safe default that #57 chose
  for the root is the unsafe default everywhere else.

### L1 — A hostile endpoint can exhaust the worker's memory: a 16 MiB cap per call, with no limit on concurrent calls  — **Low**

- **Where:** `src/adapters/rpc/fetch.ts:54` (`maxBytes = 16 MiB`), `fetch.ts:20-36` (`readCapped` builds a string),
  `fetch.ts:71` (`JSON.parse`), `fetch.ts:77` / `src/core/abi.ts:40-50` (`hexToBytes`). The worker fans out one call per
  sub-resource at `src/adapters/sw/sw.ts:71`.
- **Reproduction:** an endpoint answers every `eth_call` with `{"jsonrpc":"2.0","id":1,"result":"0x" + "00"*8_388_000}`,
  just under the cap. Any page with N sub-resources, chosen by the contract or simply a normal page with 50 assets, makes
  the worker hold N copies at once:
  - the concatenated text, about 16 M chars;
  - the parsed `result` string, about 16 M chars;
  - the decoded bytes, 8 MiB.

  At N=50 that is several GB in the service worker, which the browser kills, and the tab's loads fail.
- **Note:** a real contract cannot produce this. Under a typical 50 M `eth_call` gas cap, quadratic memory cost keeps
  return data to a few MB. So the cap's headroom above that is used only by an endpoint that is hostile or broken.
  Nothing bounds concurrency or total bytes in flight.

### L2 — Endpoint redirects are followed, which takes a call outside the validated endpoint shape  — **Low**

- **Where:** `src/adapters/rpc/fetch.ts:58-66`. `fetch` is called with the default `redirect: "follow"`. The rule
  "https, or http on loopback" is enforced only on the configured string, at `src/adapters/rpc/chains.ts:50`.
- **Reproduction:** endpoint `https://rpc.example/` answers `307 Location: http://10.0.0.5:8545/`. A 307 keeps the POST
  body. Under `gw44 get` (Node, `src/adapters/cli/node.ts:28`), the `eth_call` goes in cleartext to an internal address
  from the user's or CI's network position, and its answer is believed. In a browser, mixed-content rules block
  `http:`, but a redirect to another `https:` host that sends CORS headers is believed as well.
- **Effect:** in a browser it is mostly the known "lying endpoint" class. In the CLI it is a cleartext downgrade and an
  internal-network request primitive. `redirect: "error"` would close it.

### L3 — `gw44 get` recipe discovery reads an unbounded body before it applies the 1 MiB cap  — **Low**

- **Where:** `src/adapters/cli/node.ts:30-36`. `res.arrayBuffer()` buffers the whole response, and the length is checked
  afterwards (the comment at `node.ts:33-34` says this is deliberate).
- **Reproduction:** `gw44 get https://hostile.example/`, with no contract in the hostname. Its `/` answers
  `Content-Encoding: gzip` with a gzip bomb. Node decompresses into memory for up to the 15 s timeout, which is GBs, and
  the CLI dies with an out-of-memory error before line 36 runs.
- **Related:** `fetch` follows redirects here too. A root that redirects to another origin's shell has that origin's
  configuration reported as `read from ${url.origin}` of the original host (`src/adapters/cli/cli.ts:167`).

### L4 — The chains validator lets `http://127.0.0.1…` endpoints into a public deployable  — **Low**

- **Where:** `src/adapters/rpc/chains.ts:50`. The same rule is applied to every build: the build path is
  `src/adapters/cli/cli.ts:219` → `assemble`.
- **Reproduction:** a `chains.json` with `{"1":["http://127.0.0.1:8545","https://rpc.example"]}` is accepted for a public
  `gw44 build`. Every visitor's browser then POSTs `eth_call` to its own loopback first. Loopback counts as potentially
  trustworthy, so mixed-content rules do not block it, though Private Network Access may. Whatever process listens on
  the visitor's port 8545 (a dev node, or local malware) is believed as chain 1 and chooses the documents served into
  the public origin.
- **Why Low:** it needs a deployer mistake. But the validator exists precisely to stop the "http endpoint on a public
  host" mistake (`chains.ts:5`), and it cannot tell a dev build from a public one.

### L5 — A dead first endpoint is retried on every call, so a slow endpoint costs `n × 10 s` per resource for the whole session  — **Low**

- **Where:** `src/adapters/rpc/fetch.ts:85-92`, documented at `fetch.ts:47-51`.
- **Reproduction:** the first endpoint accepts TCP and never answers. Every sub-resource, on every page, waits the full
  10 s `AbortSignal.timeout` before failing over. A page with 30 assets that loads in parallel takes at least 10 s.
  Nothing remembers the failure.
- **Related nit, `fetch.ts:69`:** on `!res.ok` the response body is neither read nor cancelled. It is held until the 10 s
  signal fires or the body is collected as garbage. In Node (`gw44 get`), unconsumed undici bodies hold the connection.

### L6 — Contract-chosen bytes reach a terminal raw under `gw44 get`, including through an error message that skips the header-value filter  — **Low**

- **Where:** `src/adapters/cli/cli.ts:204` (`host.out(res.body)`) and `src/core/resolve.ts:79-80`. The `content-encoding`
  value is put into the error message *before* the `HEADER_VALUE` test at `resolve.ts:82`, so it can carry `ESC` and
  newlines.
- **Reproduction:** a contract returns header `["content-encoding", "\x1b]52;c;<base64>\x07"]`. `gw44 get <url>` prints
  `gw44: content-encoding ␛]52;… is not supported` to stdout, which is an OSC 52 clipboard write on terminals that
  support it. A body full of escape sequences does the same.
- **Why Low:** `curl` behaves the same for bodies. But the headers are deliberately filtered (only printable ASCII goes to
  stderr), and this path gets around that filter.

### L7 — The reload guard's window is 10 s from the previous attempt, so a slow reload cycle never trips it  — **Low**

- **Where:** `src/adapters/sw/fallback.ts:62` and `fallback.ts:84`; the loop is at `src/adapters/sw/boot.ts:85-101`.
- **Reproduction:** take a browser where registration succeeds but navigations never reach the worker. Examples are
  DevTools "Bypass for network", an extension that blocks service-worker fetch, or some private modes. Add a network
  where register + `ready` (up to 4 s) + the purge wait (up to 1 s) + reloading the shell together take more than 10 s.
  Each boot then reads its predecessor's timestamp as stale, `attemptsFrom` returns 0, and the page reloads forever.
  `MAX_ATTEMPTS` is never reached because the count resets every cycle.

### Info / nits

- **I1 — any document on the origin can write the counter** (`fallback.ts:77-91`, `boot.ts:27-36`). Unparseable values and
  future timestamps read as `MAX_ATTEMPTS`, and `attempt()` immediately rewrites a valid value. So a document can force
  at most one inline render per 10 s window and cannot drive a loop. I checked the claim at `fallback.ts:70-75`, and it
  holds. In shape 3, combined with `unregister()`, chain X can push chain Y's visitors into the no-worker path, which
  breaks deep links ("needs a service worker"). That is a minor consequence of M1.
- **I2 — every path and query goes to the RPC provider.** `encodeRequest(target.resource, target.params)`
  (`resolve.ts:68`) puts every visited path and every query parameter into `eth_call` calldata sent to a third-party
  endpoint. Tokens in query strings, such as OAuth `?code=` returns, leak to the provider. This is inherent, but it is
  not stated anywhere in scope.
- **I3 — a keyed endpoint is published twice.** The first endpoint of the default chain is printed in the `<noscript>`
  recipe (`src/adapters/build/assemble.ts:66`, `src/core/recipe.ts:47-56`), and it is also in both bundles. A deployer
  who puts an API-keyed URL in `chains.json` publishes the key. The validator does not reject `user:pass@` either.
- **I4 — `--rpc __proto__=https://x`** (`src/adapters/cli/cli.ts:137`) assigns the prototype of a plain object rather
  than an own key. In Node, `c["__proto__"]=["x"]` leaves `Object.entries(c)` unchanged. The override is silently
  dropped instead of being rejected as "not a chain id". It is harmless.
- **I5 — an endpoint string containing `__GW44_PINS__` after a non-word character** changes the marker count in
  `src/adapters/build/assemble.ts:36-42`, because chains are substituted before the pins count is checked. The build
  fails. I found no injection: values are `JSON.stringify`'d, parenthesised and then escaped by `inlineBoot`.
  `new URL("https://rpc.example/</script><x>")` is accepted by the validator, but `inline.ts:30` escapes it in the page,
  and `recipe.ts:27-29` HTML-escapes it in the `<noscript>`.
- **I6 — `writeSite` follows symlinks** inside `--out` (`src/adapters/build/output.ts:26-31`, `node.ts:16`). A pre-placed
  `dist/index.html -> ~/.bashrc` is overwritten. This is local to the deployer.
- **I7 — the deployed worker has no kill switch.** If `gw44-sw.js` later 404s, for example after the domain or repository
  is repurposed, the update fails and the installed worker keeps serving chain content to returning visitors
  indefinitely. The only cure is to deploy a new `gw44-sw.js`.

---

## Surfaces examined where I found nothing beyond the findings above

These are stated so the rollup can tell "looked, nothing" from "did not look".

- **Which contract a URL reaches.**
  - *Pinned single:* `pinnedTarget` never reads the hostname, and every path goes to `pins.default`. `/1/0xother/`
    becomes resource `["1","0xother",""]` of the pinned contract.
  - *Pinned multi:* a decoded first segment is checked with `Object.hasOwn`, and chain keys are validated as `^[1-9]…`,
    so `__proto__` and `constructor` cannot match. `%31` reaches chain 1, as `1` would. Node resolves
    `/1/%2e%2e/2/x` to `/2/x` before parsing, so it reaches chain 2, the same as a typed link. `..%2f2` stays one
    segment, `"../2"`, of chain 1.
  - *Unpinned:* host form or loopback path form only. `isLoopback` cannot be true on a public origin.
  - *Parsers in the bundle:* `__GW44_PINNED__` is folded by `define` (`tools/templates.ts:23`), so each pair ships one
    parser. The unpinned public bundle carries the loopback path form, which is inert off loopback.
  - I found no URL that reaches an unconfigured contract in a pinned build.
- **Redirects.** All three are built from validated pieces:
  - `${url.pathname}/${url.search}`, where the pathname must begin `/<digits>/0x<40 hex>`;
  - `/${first}/` with `first` a configured chain id;
  - `/${pins.default}/`.

  None can start with `//` or `/\`. `sw.ts:37` resolves the location against the request URL, and `boot.ts:77` uses it
  as a relative path. I found no redirect off the origin or off the prefix.
- **Headers.**
  - `PASSED_HEADERS` (`resolve.ts:10-22`) excludes `Set-Cookie`, `Location`, `Refresh`, `Link`, `Clear-Site-Data` and
    `Service-Worker-Allowed`.
  - Values are limited to tab and printable ASCII.
  - `cache-control: no-store` and `nosniff` are appended last and cannot be supplied by a contract.
  - Statuses are 200–599, with null-body statuses emptied. A 3xx without `Location` is a renderable document.
  - Contract-chosen `text/html`, `image/svg+xml` or XHTML at any sub-path runs script in the contract's origin. That
    matters only where origins are shared: M1, and M2 for cookies.
- **Inline `document.write`.**
  - It runs only at top level, for the root, with the default framing policy matched exactly.
  - `html()` responses carry no other contract headers.
  - Non-200 and non-HTML responses are shown with `textContent`.
- **Worker `fetch` listener.**
  - Cross-origin requests and anything other than GET/HEAD go to the network.
  - The worker's own path is reserved both raw and decoded.
  - Malformed percent-encoding is answered as a 400.
- **ABI decoder.**
  - Every word read is bounds-checked and safe-integer checked, with high bytes required to be zero.
  - `bytesAt` returns a `subarray`, with no allocation sized by the input.
  - The header count is at most 64, and header bytes are summed before decoding, at most 16 KiB.
  - `hexToBytes` is a single pass over input already capped at 16 MiB.
  - I found no read past the end, no allocation chosen by the input, and no loop bound set by the input above 64.
- **The RPC client** sends `credentials: "omit"` and `referrerPolicy: "no-referrer"`. The timeout signal also bounds
  reading the body, and `readCapped` counts decompressed bytes and cancels the reader at the cap.
- **Build substitution.** Chains and pins are validated (`chains.ts`, `parsePins`/`parsePin`), emitted with
  `JSON.stringify`, parenthesised, and counted against the template. Escaping happens after substitution
  (`assemble.ts:67`). The recipe JSON escapes `<`, and the recipe text escapes `& < >`. Replacements use function form,
  so `$&` in the minified code does not expand.
