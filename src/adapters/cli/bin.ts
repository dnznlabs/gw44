// The `gw44` command. The endpoints are compiled in, as they are in the worker (roadmap decision 4).
import chains from "../../../chains.json" with { type: "json" };
import type { Templates } from "../build/templates.ts";
import { createCli } from "./cli.ts";
import { createNodeHost } from "./node.ts";

// `exit`, not a returned code: an idle keep-alive socket to an endpoint would hold the process open.
// The deployable `gw44 build` fills in, compiled into this file by `tools/build-npm.ts`.
declare const __GW44_TEMPLATES__: Templates;

process.exit(await createCli(createNodeHost(), { chains, templates: __GW44_TEMPLATES__ }).run(process.argv.slice(2)));
