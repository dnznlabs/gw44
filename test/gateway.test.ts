import assert from "node:assert/strict";
import { test } from "node:test";
import { type MemoryCalls, createMemoryRpc, memoryKey } from "../src/adapters/rpc/memory.ts";
import { HTML_SELECTOR } from "../src/core/abi.ts";
import { createGateway } from "../src/core/gateway.ts";
import { ADDRESS, htmlResult } from "./helpers.ts";

const text = (b: Uint8Array): string => new TextDecoder().decode(b);
const calls: MemoryCalls = new Map([[memoryKey("1", ADDRESS, HTML_SELECTOR), htmlResult("<p>hi</p>")]]);
const rpc = createMemoryRpc(["1"], calls);

test("a URL that names a contract resolves to its response", async () => {
  const gateway = createGateway({ rpc });

  const result = await gateway.get(new URL(`https://${ADDRESS}.1.gw44.io/`));

  assert.equal(result.kind, "response");
  assert.equal(result.kind === "response" && text(result.response.body), "<p>hi</p>");
});

test("a URL that names no contract is unnamed, with no call", async () => {
  const gateway = createGateway({ rpc });

  const result = await gateway.get(new URL("https://example.com/"));

  assert.deepEqual(result, { kind: "unnamed" });
});

test("a pinned gateway serves its contract whatever the hostname", async () => {
  const gateway = createGateway({ rpc, pins: { default: "1", contracts: { "1": ADDRESS } } });

  const result = await gateway.get(new URL("https://example.com/"));

  assert.equal(result.kind === "response" && result.response.status, 200);
});

test("the root of a several-chain gateway is a redirect, reported and not followed", async () => {
  const pins = { default: "1", contracts: { "1": ADDRESS, "10": ADDRESS } };
  const gateway = createGateway({ rpc, pins });

  const result = await gateway.get(new URL("https://example.com/?a=b"));

  assert.deepEqual(result, { kind: "redirect", location: "/1/?a=b", status: 302 });
});

test("a path no configured contract answers is a 404 response, not a throw", async () => {
  const pins = { default: "1", contracts: { "1": ADDRESS, "10": ADDRESS } };
  const gateway = createGateway({ rpc, pins });

  const result = await gateway.get(new URL("https://example.com/nope/"));

  assert.equal(result.kind === "response" && result.response.status, 404);
});
