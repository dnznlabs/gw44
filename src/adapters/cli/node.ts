import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createFetchRpc } from "../rpc/fetch.ts";
import type { CliHost } from "./host.ts";

const PAGE_MS = 15_000;
const PAGE_LIMIT = 1 << 20;

/** Streamed against the cap, so a host that sends gigabytes, or a compressed bomb, costs one megabyte. */
async function readCapped(res: Response, url: URL): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let seen = 0;
  if (res.body === null) return new Uint8Array();
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    seen += value.length;
    if (seen > PAGE_LIMIT) {
      await reader.cancel();
      throw new Error(`${url.origin} sent over ${PAGE_LIMIT} B, not a gw44 shell`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(seen);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export function createNodeHost(): CliHost {
  return {
    env: process.env,
    readText: (path) => readFile(path, "utf8"),
    async ensureDir(dir) {
      await mkdir(dir, { recursive: true });
      return readdir(dir);
    },
    writeText: (path, text) => writeFile(path, text),
    readBytes: async (path) => new Uint8Array(await readFile(path)),
    /* Waits for the write: the entry point exits as soon as `run` returns, and a pipe may not have
       taken a large body by then. A write error resolves too: it is a reader that closed the pipe
       early (`| head`), which is the reader's choice and not a failure of the read. */
    out: (bytes) =>
      new Promise((done) => {
        process.stdout.once("error", () => done());
        process.stdout.write(bytes, () => done());
      }),
    err: (line) => console.error(line),
    now: () => performance.now(),
    createRpc: (chains) => createFetchRpc(chains),
    async fetchText(url) {
      const res = await fetch(url, { signal: AbortSignal.timeout(PAGE_MS) });
      // The root is the shell with a 200; anything else is the host's error, not a page without a recipe.
      if (!res.ok) throw new Error(`${url.href} answered ${res.status}`);
      // Another origin's shell carries that origin's configuration, which would be reported as this one's.
      const final = new URL(res.url);
      if (final.origin !== url.origin) {
        await res.body?.cancel();
        throw new Error(`${url.origin} redirects to ${final.origin}; ask for a URL there instead`);
      }
      return new TextDecoder().decode(await readCapped(res, url));
    },
  };
}
