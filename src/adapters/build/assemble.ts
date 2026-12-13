import { writeRecipe } from "../../core/recipe.ts";
import type { Pins } from "../../core/target.ts";
import type { Chains } from "../rpc/fetch.ts";
import { inlineBoot } from "./inline.ts";
import { CHAINS_MARKER, PINS_MARKER, type Templates } from "./templates.ts";

/** The worker is code every visitor of every contract executes, so its size is a gate, not a note. */
export const SW_LIMIT = 16_384;

export interface Site {
  /** `gw44-sw.js`. */
  readonly sw: string;
  /** `index.html`, written again as `404.html`. */
  readonly page: string;
}

/**
 * The chains a build compiles in: every one for an ordinary build, and for a pinned one only the
 * chains it names, each of which the chains file must carry. `where` names the configuration in
 * the error.
 */
export function endpointsFor(chains: Chains, pins: Pins | null, where: string): Chains {
  if (pins === null) return chains;
  const only: Record<string, readonly string[]> = {};
  for (const chain of Object.keys(pins.contracts)) {
    const endpoints = chains[chain];
    if (endpoints === undefined) throw new Error(`${where} names chain ${chain}, which the chains file does not carry`);
    only[chain] = endpoints;
  }
  return only;
}

/* Replaced as an identifier, never inside a longer one, and the count is checked: a template with a
   marker missing or doubled was compiled from a different `config.ts`, and substituting into it
   would build a worker that reads a global nobody defines, or two copies of the configuration. */
function substitute(code: string, marker: string, value: unknown, expected: number, what: string): string {
  const pattern = new RegExp(`\\b${marker}\\b`, "g");
  const found = code.match(pattern)?.length ?? 0;
  if (found !== expected) throw new Error(`the ${what} template has ${found} ${marker}; expected ${expected}`);
  // Parenthesised, so an object literal is an expression wherever the compiler put the marker.
  return code.replace(pattern, () => `(${JSON.stringify(value)})`);
}

/**
 * The deployable for one configuration, from compiled templates. Pure, and throws an `Error` naming
 * the problem; nothing is written here, so a failure leaves the output directory as it was (#74).
 */
export function assemble(templates: Templates, endpoints: Chains, pins: Pins | null): Site {
  const pair = pins === null ? templates.plain : templates.pinned;
  const fill = (code: string, what: string): string => {
    const withChains = substitute(code, CHAINS_MARKER, endpoints, 1, what);
    return pins === null
      ? substitute(withChains, PINS_MARKER, null, 0, what)
      : substitute(withChains, PINS_MARKER, pins, 1, what);
  };
  const sw = fill(pair.sw, "worker");
  /* The size gate measures the bytes that would be written rather than the string's length in
     UTF-16 units, which are equal only while the output is ASCII. */
  const swBytes = new TextEncoder().encode(sw).length;
  if (swBytes > SW_LIMIT) {
    throw new Error(`gw44-sw.js would be ${swBytes} B, over the ${SW_LIMIT} B limit; nothing was written`);
  }
  /* The recipe goes in after the boot script, whose escaping leaves no `<!--` for a marker to match.
     An ordinary build has none: there the hostname is what names the contract. */
  const recipe = pins === null ? null : writeRecipe(pins, endpoints[pins.default]?.[0] ?? "");
  const page = inlineBoot(templates.shell, fill(pair.boot, "boot"))
    .replace("<!--@config@-->", () => recipe?.config ?? "")
    .replace("<!--@recipe@-->", () => recipe?.text ?? "");
  return { sw, page };
}
