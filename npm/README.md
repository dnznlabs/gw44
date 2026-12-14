# gw44

Reads an application a contract serves on chain: [ERC-8244](https://eip.tools/eip/8244) `html()` at `/` and [ERC-5219](https://eips.ethereum.org/EIPS/eip-5219) `request()` at every other path. No browser and no gateway server: the chain is read from your machine, over JSON-RPC.

A gw44 gateway is a static site that resolves these in the visitor's browser, so `curl` against one returns only its loading page. This package is the same resolver for a script, an agent or another program.

## Command

```bash
npx @dnzn/gw44 get https://<contract>.<chain>.<base>/
npx @dnzn/gw44 get https://your-domain.example/<chain>/widget.js
npx @dnzn/gw44 get https://your-domain.example/widget.js --pin <chain>:<address>
npx @dnzn/gw44 get https://your-domain.example/<chain>/ --config gw44.json
npx @dnzn/gw44 get <url> --rpc <chain>=https://your-node.example
```

The body goes to stdout; the status line and headers go to stderr. It exits 0 for a status below 400, 1 for an error response and 2 for a mistake in the arguments. A redirect is printed and not followed.

A gateway on a project's own domain does not name its contract in the URL, so the command reads the configuration the site publishes in its own page, says so on stderr, and uses its contracts with its own endpoints. A site that publishes none takes `--pin`, or `--config` for a project on several chains (`{"default": "<chain>", "contracts": {"<chain>": "<address>"}}`); either overrides what the site publishes.

Public endpoints for a few chains are built in. `--rpc` replaces one chain's and `--chains <file>` replaces the list; an endpoint is `https`, or `http` on loopback. One endpoint's answer is taken as the chain's: there is no quorum and no proof, so use an endpoint you trust.

## Building a gateway

```bash
npx @dnzn/gw44@<version> build --config gw44.json --chains chains.json --out site
npx @dnzn/gw44@<version> build --pin <chain>:<address>
```

Writes a gateway's whole deployable into `--out` (default `dist`), which holds nothing else: `index.html`, `404.html` and `gw44-sw.js`, with the endpoints and the contracts compiled in. It prints each file's SHA-256 and size. Upload the three to any static host. With neither `--pin` nor `--config` it is the ordinary gateway, which serves any contract its hostname names. No bundler runs: a version writes the same bytes on every machine, and the same bytes as `make build` at the commit it was published from.

## Library

```ts
import { createFetchRpc, createGateway, parsePin } from "@dnzn/gw44";

const gateway = createGateway({
  rpc: createFetchRpc({ "1": ["https://your-node.example"] }),
  pins: parsePin("1:0x…"),
});
const result = await gateway.get(new URL("https://any.host/widget.js"));
if (result.kind === "response") console.log(result.response.status, result.response.body.length);
```

`get()` never throws: it resolves to a response, a redirect, or `unnamed` for a URL that names no contract. `rpc` is anything with `supports()` and `call()`; `createMemoryRpc` is a map-backed one for tests.

Node 22 or later. No dependencies. MIT.
