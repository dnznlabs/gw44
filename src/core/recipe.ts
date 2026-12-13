import { GatewayError } from "./errors.ts";
import { type Pins, parsePins } from "./target.ts";

/*
 * The recipe: what a configured build writes into its shell so that a reader with no browser — `curl`,
 * an agent, `gw44 get` — can tell which contracts the site serves and read them itself. Two parts:
 * the configuration, as the JSON `gw44.json` already is, for programs; and a few lines of text with
 * `cast` commands, for people. Once a client other than ours reads the JSON its shape is a one-way
 * door (M08), which is why it is the configuration file's shape and not a new one.
 */

/** The element a reader looks for. Part of the format: changing it breaks every client. */
const OPEN = '<script type="application/json" id="gw44-config">';
const CLOSE = "</script>";

/** Any `<` escaped, so no value can end the script element or open a comment inside it. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/** One argument for a POSIX shell, whatever it holds: the endpoint is the deployer's string, and a
 *  visitor pastes these lines (A3, the 2026-12-13 review). */
function shellWord(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function text(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export interface Recipe {
  /** The configuration element, for the shell's `<!--@config@-->`. */
  config: string;
  /** Lines for people, for the shell's `<!--@recipe@-->`, inside a `<pre>`. */
  text: string;
}

/** The recipe for a configured build. `endpoint` is one of the default chain's, named in the text. */
export function writeRecipe(pins: Pins, endpoint: string): Recipe {
  const chains = Object.keys(pins.contracts);
  const address = pins.contracts[pins.default] ?? "";
  const one = chains.length === 1;
  const where = one
    ? `This site serves contract ${address} on chain ${pins.default}, at every path.`
    : `This site serves ${chains.map((c) => `chain ${c} at /${c}/ from ${pins.contracts[c]}`).join(", ")}; / goes to /${pins.default}/.`;
  const base = one ? "/" : `/${pins.default}/`;
  const rpc = shellWord(endpoint);
  const config: Pins = { default: pins.default, contracts: pins.contracts };
  if (pins.frame !== undefined) config.frame = pins.frame;
  const lines = [
    "",
    where,
    "The configuration is the JSON in the gw44-config element of this page.",
    "By hand, the bytes exactly as the gateway serves them, with Foundry's cast and jq:",
    `  cast call ${address} 'html()(string)' --rpc-url ${rpc} --json | jq -j '.[0]'`,
    `  cast call ${address} 'request(string[],(string,string)[])(uint16,string,(string,string)[])' '["widget.js"]' '[]' --rpc-url ${rpc} --json | jq -j '.[1]'`,
    `The first is the document at ${base}, the second ${base}widget.js; any path is its segments in the list.`,
  ];
  return { config: `${OPEN}${scriptJson(config)}${CLOSE}`, text: text(lines.join("\n")) };
}

/**
 * The configuration a page carries, or null when it carries none. Throws when it carries one that
 * does not parse: a site that publishes a broken recipe is answered with that, not with a 404.
 */
export function readRecipe(page: string): Pins | null {
  const start = page.indexOf(OPEN);
  if (start === -1) return null;
  const end = page.indexOf(CLOSE, start + OPEN.length);
  if (end === -1) throw new GatewayError("bad-target", "the page's gw44-config element is not closed");
  let value: unknown;
  try {
    value = JSON.parse(page.slice(start + OPEN.length, end)) as unknown;
  } catch {
    throw new GatewayError("bad-target", "the page's gw44-config element is not JSON");
  }
  return parsePins(value);
}
