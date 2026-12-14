// Builds the whole deployable: dist/gw44-sw.js, dist/index.html and its copy dist/404.html.
//   node tools/build.ts            chains from ./chains.json, output to ./dist
//   GW44_CHAINS=… GW44_OUT=… node tools/build.ts
//   GW44_PIN=<chain>:<address>     one contract at every URL, that chain's endpoints only
//   GW44_CONFIG=gw44.json          one project's contract per chain, each under /<chain>/
// It is the published `gw44 build` run from source, over templates compiled here: one build path,
// so the package at a version writes what `make build` writes at that version's commit.
import chains from "../chains.json" with { type: "json" };
import { createCli } from "../src/adapters/cli/cli.ts";
import { createNodeHost } from "../src/adapters/cli/node.ts";
import { compileTemplates } from "./templates.ts";

const templates = await compileTemplates();
process.exit(await createCli(createNodeHost(), { chains, templates }).run(["build", ...process.argv.slice(2)]));
