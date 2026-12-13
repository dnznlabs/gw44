// Resolves one gateway URL through the core, with no browser: status and headers to stderr, body to
// stdout. The scriptable check a static gateway otherwise lacks, since curl only ever sees the shell.
// The published `gw44 get` is the same adapter; this entry runs it from source, with no build.
//   node tools/get.ts http://localhost:8244/11155111/0x…/widget.js
//   node tools/get.ts https://0x….11155111.gw44.io/
//   GW44_PIN=<chain>:<address> node tools/get.ts https://any.host/  resolve as a pinned build does
//   GW44_CONFIG=gw44.json node tools/get.ts https://any.host/<chain>/   …as a configured build does
import chains from "../chains.json" with { type: "json" };
import { createCli } from "../src/adapters/cli/cli.ts";
import { createNodeHost } from "../src/adapters/cli/node.ts";

process.exit(await createCli(createNodeHost(), { chains }).run(["get", ...process.argv.slice(2)]));
