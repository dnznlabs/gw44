import assert from "node:assert/strict";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { createNodeHost } from "../src/adapters/cli/node.ts";

async function listen(handler: Parameters<typeof createServer>[1]): Promise<{ server: Server; origin: string }> {
  const server = createServer(handler);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test("a page that never ends is refused at the cap, not read whole", async () => {
  const chunk = Buffer.alloc(64 * 1024, 0x61);
  const { server, origin } = await listen((_req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    const pump = (): void => {
      while (res.write(chunk));
      res.once("drain", pump);
    };
    res.on("error", () => {});
    pump();
  });

  try {
    await assert.rejects(createNodeHost().fetchText(new URL(`${origin}/`)), /sent over 1048576 B/);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("a root that redirects to another origin is refused, naming it", async () => {
  const other = await listen((_req, res) => res.end("<!doctype html>"));
  const { server, origin } = await listen((_req, res) => {
    res.writeHead(302, { location: `${other.origin}/` });
    res.end();
  });

  try {
    await assert.rejects(createNodeHost().fetchText(new URL(`${origin}/`)), new RegExp(`redirects to ${other.origin}`));
  } finally {
    for (const s of [server, other.server]) {
      s.closeAllConnections();
      s.close();
    }
  }
});

test("a page within the cap on the same origin is read", async () => {
  const { server, origin } = await listen((_req, res) => res.end("<!doctype html><p>shell</p>"));

  try {
    const page = await createNodeHost().fetchText(new URL(`${origin}/`));

    assert.equal(page, "<!doctype html><p>shell</p>");
  } finally {
    server.close();
  }
});
