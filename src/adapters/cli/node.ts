import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createFetchRpc } from "../rpc/fetch.ts";
import type { CliHost } from "./host.ts";

const PAGE_MS = 15_000;
const PAGE_LIMIT = 1 << 20;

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
      // Read whole and then capped, rather than streamed: a shell is under 10 kB, and a host that
      // sends more than the cap is not serving one.
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > PAGE_LIMIT) throw new Error(`${url.origin} sent ${bytes.length} B, not a gw44 shell`);
      return new TextDecoder().decode(bytes);
    },
  };
}
