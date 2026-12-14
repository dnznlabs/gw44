import assert from "node:assert/strict";
import { test } from "node:test";
import { SW_LIMIT, assemble, endpointsFor } from "../src/adapters/build/assemble.ts";
import type { Templates } from "../src/adapters/build/templates.ts";
import { parsePins } from "../src/core/target.ts";
import { ADDRESS } from "./helpers.ts";

/** Hand-written templates with the markers where the compiler leaves them: one statement each. */
const TEMPLATES: Templates = {
  shell: "<noscript><!--@recipe@--></noscript><!--@config@--><script>/*@boot@*/</script>",
  plain: { sw: "var c=__GW44_CHAINS__;", boot: "var b=__GW44_CHAINS__;" },
  pinned: { sw: "var c=__GW44_CHAINS__,p=__GW44_PINS__;", boot: "var b=__GW44_CHAINS__,q=__GW44_PINS__;" },
};
const CHAINS = { "1": ["https://one.invalid"], "5": ["https://five.invalid"] };
const PINS = parsePins({ contracts: { "1": ADDRESS }, default: "1" });

test("an ordinary build compiles in every chain, and no configuration or recipe", () => {
  const site = assemble(TEMPLATES, CHAINS, null);

  assert.equal(site.sw, `var c=(${JSON.stringify(CHAINS)});`);
  assert.equal(site.page, `<noscript></noscript><script>var b=(${JSON.stringify(CHAINS)});</script>`);
});

test("a pinned build compiles in its configuration, and writes the recipe into the page", () => {
  const endpoints = endpointsFor(CHAINS, PINS, "gw44.json");

  const site = assemble(TEMPLATES, endpoints, PINS);

  assert.equal(site.sw, `var c=({"1":["https://one.invalid"]}),p=(${JSON.stringify(PINS)});`);
  assert.match(site.page, /<script type="application\/json" id="gw44-config">/);
  assert.match(site.page, /cast call/);
});

test("a pinned build naming a chain the chains file lacks is refused, naming where", () => {
  const pins = parsePins({ contracts: { "7": ADDRESS }, default: "7" });

  assert.throws(() => endpointsFor(CHAINS, pins, "gw44.json"), /gw44\.json names chain 7/);
});

test("a template whose marker is missing or doubled is refused rather than filled", () => {
  const missing = { ...TEMPLATES, plain: { ...TEMPLATES.plain, sw: "var c=1;" } };
  const doubled = { ...TEMPLATES, pinned: { ...TEMPLATES.pinned, boot: "__GW44_PINS__;__GW44_CHAINS__;__GW44_PINS__" } };
  const stray = { ...TEMPLATES, plain: { ...TEMPLATES.plain, boot: "__GW44_CHAINS__;__GW44_PINS__" } };

  assert.throws(() => assemble(missing, CHAINS, null), /worker template has 0 __GW44_CHAINS__; expected 1/);
  assert.throws(() => assemble(doubled, CHAINS, PINS), /boot template has 2 __GW44_PINS__; expected 1/);
  assert.throws(() => assemble(stray, CHAINS, null), /boot template has 1 __GW44_PINS__; expected 0/);
});

test("a marker inside a longer identifier is not a marker", () => {
  const longer = { ...TEMPLATES, plain: { ...TEMPLATES.plain, sw: "var x__GW44_CHAINS__=1,c=__GW44_CHAINS__;" } };

  const site = assemble(longer, CHAINS, null);

  assert.ok(site.sw.startsWith("var x__GW44_CHAINS__=1,c=({"));
});

test("a worker over the limit is refused, measured in bytes rather than UTF-16 units", () => {
  // Two bytes each in UTF-8, one unit each in a string: under the limit by length, over it by size.
  const wide = "é".repeat(SW_LIMIT / 2);
  const big = { ...TEMPLATES, plain: { ...TEMPLATES.plain, sw: `var c=__GW44_CHAINS__;"${wide}"` } };

  assert.throws(() => assemble(big, CHAINS, null), new RegExp(`over the ${SW_LIMIT} B limit`));
});
