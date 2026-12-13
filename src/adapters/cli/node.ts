import { readFile } from "node:fs/promises";
import { createFetchRpc } from "../rpc/fetch.ts";
import type { CliHost } from "./host.ts";

export function createNodeHost(): CliHost {
  return {
    env: process.env,
    readText: (path) => readFile(path, "utf8"),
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
  };
}
