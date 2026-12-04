// The `gw44` command. The endpoints are compiled in, as they are in the worker (roadmap decision 4).
import chains from "../../../chains.json" with { type: "json" };
import { createCli } from "./cli.ts";
import { createNodeHost } from "./node.ts";

// `exit`, not a returned code: an idle keep-alive socket to an endpoint would hold the process open.
process.exit(await createCli(createNodeHost(), { chains }).run(process.argv.slice(2)));
