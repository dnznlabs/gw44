import assert from "node:assert/strict";
import { test } from "node:test";
import { createCli } from "../src/adapters/cli/cli.ts";
import { type MemoryHost, type MemoryHostOptions, createMemoryHost } from "../src/adapters/cli/memory.ts";
import { type MemoryCalls, memoryKey } from "../src/adapters/rpc/memory.ts";
import { HTML_SELECTOR, encodeRequest } from "../src/core/abi.ts";
import { writeRecipe } from "../src/core/recipe.ts";
import { ADDRESS, htmlResult, requestResult } from "./helpers.ts";

const HOST_FORM = `https://${ADDRESS}.1.gw44.io`;
const text = (host: MemoryHost): string => new TextDecoder().decode(Buffer.concat(host.stdout));

/** One contract on chain 1 and the same on chain 5, which the default chains do not carry. */
function calls(): MemoryCalls {
  return new Map([
    [memoryKey("1", ADDRESS, HTML_SELECTOR), htmlResult("<p>hi</p>")],
    [memoryKey("5", ADDRESS, HTML_SELECTOR), htmlResult("<p>five</p>")],
    [
      memoryKey("1", ADDRESS, encodeRequest(["widget.js"], [])),
      requestResult(200, "let a;", [["Content-Type", "text/javascript"]]),
    ],
  ]);
}

function setup(options: MemoryHostOptions = {}): { host: MemoryHost; run: (...argv: string[]) => Promise<number> } {
  const host = createMemoryHost({ calls: calls(), ...options });
  const cli = createCli(host, { chains: { "1": ["https://one.invalid"] } });
  return { host, run: (...argv) => cli.run(argv) };
}

test("get writes the body to stdout and the status and headers to stderr", async () => {
  const { host, run } = setup();

  const code = await run("get", `${HOST_FORM}/widget.js`);

  assert.equal(code, 0);
  assert.equal(text(host), "let a;");
  assert.equal(host.stderr[0], "200 6 B 5 ms");
  assert.ok(host.stderr.includes("content-type: text/javascript"));
});

test("an error response exits 1 with its plain-text body", async () => {
  const { host, run } = setup();

  const code = await run("get", `${HOST_FORM}/missing`);

  assert.equal(code, 1);
  assert.match(host.stderr[0] ?? "", /^404 /);
  assert.match(text(host), /^gw44: /);
});

test("--pin serves the pinned contract from a URL that names none", async () => {
  const { host, run } = setup();

  const code = await run("get", "https://example.com/", "--pin", `1:${ADDRESS}`);

  assert.equal(code, 0);
  assert.equal(text(host), "<p>hi</p>");
});

test("GW44_PIN is read when --pin is absent", async () => {
  const { host, run } = setup({ env: { GW44_PIN: `1:${ADDRESS}` } });

  const code = await run("get", "https://example.com/");

  assert.equal(code, 0);
  assert.equal(text(host), "<p>hi</p>");
});

test("--config reports the root's redirect and follows nothing", async () => {
  const config = JSON.stringify({ default: "1", contracts: { "1": ADDRESS, "5": ADDRESS } });
  const { host, run } = setup({ files: { "gw44.json": config } });

  const code = await run("get", "https://example.com/", "--config", "gw44.json");

  assert.equal(code, 0);
  assert.deepEqual(host.stderr, ["302 0 B 5 ms", "location: /1/"]);
  assert.equal(host.stdout.length, 0);
});

test("--rpc configures a chain the defaults do not carry", async () => {
  const { host, run } = setup();
  const url = `https://${ADDRESS}.5.gw44.io/`;

  const without = await run("get", url);
  const withRpc = await run("get", url, "--rpc", "5=https://five.invalid");

  assert.equal(without, 1);
  assert.equal(withRpc, 0);
  assert.equal(new TextDecoder().decode(host.stdout[1]), "<p>five</p>");
});

test("--chains replaces the default endpoints", async () => {
  const { run } = setup({ files: { "chains.json": JSON.stringify({ "5": ["https://five.invalid"] }) } });

  const code = await run("get", `${HOST_FORM}/`, "--chains", "chains.json");

  assert.equal(code, 1);
});

test("a chains file of the wrong shape is a mistake in the arguments, never a 404", async () => {
  const shapes = ['{"1":"https://one.invalid"}', "[1,2,3]", '"nope"', "null", '{"1":["http://public.invalid"]}', "{"];

  for (const shape of shapes) {
    const { host, run } = setup({ files: { "chains.json": shape } });

    const code = await run("get", `${HOST_FORM}/`, "--chains", "chains.json");

    assert.equal(code, 2, shape);
    assert.match(host.stderr[0] ?? "", /^gw44: .*chains\.json: /, shape);
    assert.equal(host.stdout.length, 0, shape);
  }
});

test("an option beats the environment for the same setting", async () => {
  const config = JSON.stringify({ contracts: { "5": ADDRESS } });
  const pinOverConfig = setup({ env: { GW44_CONFIG: "absent.json" } });
  const configOverPin = setup({ env: { GW44_PIN: `1:${ADDRESS}` }, files: { "gw44.json": config } });

  const pinned = await pinOverConfig.run("get", "https://example.com/", "--pin", `1:${ADDRESS}`);
  const configured = await configOverPin.run("get", "https://example.com/", "--config", "gw44.json", "--rpc", "5=https://five.invalid");

  assert.equal(pinned, 0);
  assert.equal(text(pinOverConfig.host), "<p>hi</p>");
  assert.equal(configured, 0);
  assert.equal(text(configOverPin.host), "<p>five</p>");
});

test("a variable set but empty is a mistake, as it is to the build", async () => {
  for (const name of ["GW44_PIN", "GW44_CONFIG"]) {
    const { host, run } = setup({ env: { [name]: "" } });

    const code = await run("get", `${HOST_FORM}/`);

    assert.equal(code, 2, name);
    assert.match(host.stderr[0] ?? "", new RegExp(`^gw44: ${name} is set but empty`));
  }
});

test("a root document carries the configuration's framing setting", async () => {
  const framed = (frame: string): string => JSON.stringify({ contracts: { "1": ADDRESS }, frame });
  const self = setup({ files: { "gw44.json": framed("self") } });
  const any = setup({ files: { "gw44.json": framed("any") } });

  await self.run("get", "https://example.com/", "--config", "gw44.json");
  await any.run("get", "https://example.com/", "--config", "gw44.json");

  assert.ok(self.host.stderr.includes("content-security-policy: frame-ancestors 'self'"));
  assert.ok(!any.host.stderr.some((line) => line.startsWith("content-security-policy")));
});

/** A configured site's root page, as a build writes it: chain 1 and chain 5, `/` going to 1. */
function sitePage(): string {
  const { config, text } = writeRecipe({ default: "1", contracts: { "1": ADDRESS, "5": ADDRESS } }, "https://site.invalid");
  return `<pre>gw44: loading from chain…</pre><noscript><pre>${text}</pre></noscript>${config}<script></script>`;
}

test("with no option and no contract in the URL, the site's published configuration is used", async () => {
  const { host, run } = setup({ pages: { "https://site.example/": sitePage() } });

  const code = await run("get", "https://site.example/1/widget.js");

  assert.equal(code, 0);
  assert.equal(text(host), "let a;");
  assert.equal(host.stderr[0], `config: 1:${ADDRESS} 5:${ADDRESS} (default 1), read from https://site.example`);
});

test("a site's configuration chooses the contract and never the endpoint", async () => {
  // Chain 5 is in the site's configuration but not in this command's endpoints.
  const { host, run } = setup({ pages: { "https://site.example/": sitePage() } });

  const code = await run("get", "https://site.example/5/");

  assert.equal(code, 1);
  assert.match(host.stderr[1] ?? "", /^\d{3} /);
  assert.match(text(host), /^gw44: /);
});

test("a site with no configuration, a broken one or no page at all is a mistake in the arguments", async () => {
  const broken = '<script type="application/json" id="gw44-config">{"contracts":[]}</script>';
  const cases: [string, Record<string, string>, RegExp][] = [
    ["https://plain.example/x", { "https://plain.example/": "<html></html>" }, /publishes no configuration/],
    ["https://broken.example/x", { "https://broken.example/": broken }, /does not parse/],
    ["https://gone.example/x", {}, /could not be read/],
  ];

  for (const [url, pages, message] of cases) {
    const { host, run } = setup({ pages });

    const code = await run("get", url);

    assert.equal(code, 2, url);
    assert.equal(host.stdout.length, 0, url);
    assert.match(host.stderr.join("\n"), message, url);
  }
});

test("mistakes in the arguments exit 2 and write nothing to stdout", async () => {
  const cases: string[][] = [
    [],
    ["get"],
    ["fetch", `${HOST_FORM}/`],
    ["get", "not a url"],
    ["get", "https://example.com/"],
    ["get", `${HOST_FORM}/`, "--pin", "nope"],
    ["get", `${HOST_FORM}/`, "--pin", `1:${ADDRESS}`, "--config", "gw44.json"],
    ["get", `${HOST_FORM}/`, "--config", "absent.json"],
    ["get", `${HOST_FORM}/`, "--chains", "absent.json"],
    ["get", `${HOST_FORM}/`, "--rpc", "1=ftp://x"],
    ["get", `${HOST_FORM}/`, "--rpc", "http://x"],
    ["get", `${HOST_FORM}/`, "--rpc", "__proto__=https://x.invalid"],
    ["get", `${HOST_FORM}/`, "--unknown"],
  ];

  for (const argv of cases) {
    const { host, run } = setup();

    const code = await run(...argv);

    assert.equal(code, 2, argv.join(" "));
    assert.equal(host.stdout.length, 0, argv.join(" "));
    assert.ok(host.stderr.length > 0, argv.join(" "));
  }
});

test("--help prints the usage to stdout and exits 0", async () => {
  const { host, run } = setup();

  const code = await run("--help");

  assert.equal(code, 0);
  assert.match(text(host), /^usage: gw44 get/);
});

const TEMPLATES = {
  shell: "<!--@config@--><script>/*@boot@*/</script>",
  plain: { sw: "var c=__GW44_CHAINS__;", boot: "var b=__GW44_CHAINS__;" },
  pinned: { sw: "var c=__GW44_CHAINS__,p=__GW44_PINS__;", boot: "var b=__GW44_CHAINS__,q=__GW44_PINS__;" },
};

function builder(options: MemoryHostOptions = {}): { host: MemoryHost; files: Record<string, string>; run: (...argv: string[]) => Promise<number> } {
  const files: Record<string, string> = options.files ?? {};
  const host = createMemoryHost({ ...options, files });
  const cli = createCli(host, { chains: { "1": ["https://one.invalid"] }, templates: TEMPLATES });
  return { host, files, run: (...argv) => cli.run(argv) };
}

test("build writes the three files into --out and prints their hashes, sorted by name", async () => {
  const { host, files, run } = builder();

  const code = await run("build", "--out", "site", "--pin", `1:${ADDRESS}`);

  assert.equal(code, 0, host.stderr.join("\n"));
  assert.deepEqual(Object.keys(files).sort(), ["site/404.html", "site/gw44-sw.js", "site/index.html"]);
  assert.equal(files["site/404.html"], files["site/index.html"]);
  const lines = text(host).trimEnd().split("\n");
  assert.equal(lines[0], `built site/ (pinned to 1:${ADDRESS}):`);
  assert.match(lines[2] ?? "", /^ {2}[0-9a-f]{64} +\d+ {2}gw44-sw\.js$/);
});

test("build refuses an output directory holding anything else, and writes nothing", async () => {
  const { host, files, run } = builder({ files: { "dist/stray.html": "x" } });

  const code = await run("build");

  assert.equal(code, 1);
  assert.match(host.stderr.join("\n"), /dist\/ holds stray\.html/);
  assert.deepEqual(Object.keys(files), ["dist/stray.html"]);
});

test("build without compiled templates refuses, and says where a build comes from", async () => {
  const host = createMemoryHost();
  const cli = createCli(host, { chains: { "1": ["https://one.invalid"] } });

  const code = await cli.run(["build"]);

  assert.equal(code, 1);
  assert.match(host.stderr.join("\n"), /no compiled templates/);
});

test("--out belongs to build, and GW44_OUT set but empty is refused", async () => {
  const { host, run } = builder({ env: { GW44_OUT: " " } });

  assert.equal(await run("get", HOST_FORM, "--out", "x"), 2);
  assert.equal(await run("build"), 2);
  assert.match(host.stderr.join("\n"), /GW44_OUT is set but empty/);
});
