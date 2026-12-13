import { type MemoryCalls, createMemoryRpc } from "../rpc/memory.ts";
import type { CliHost } from "./host.ts";

export interface MemoryHost extends CliHost {
  /** Everything written to `out`, in order. */
  readonly stdout: Uint8Array[];
  readonly stderr: string[];
}

export interface MemoryHostOptions {
  env?: Record<string, string>;
  /** Path to contents. A path not listed cannot be read. */
  files?: Record<string, string>;
  calls?: MemoryCalls;
  /** URL to the page a host serves there. A URL not listed cannot be fetched. */
  pages?: Record<string, string>;
}

/**
 * The local host: files and a chain in maps, output kept in arrays. Its `Rpc` supports exactly the
 * chains it is created with, so which chains the command line configured shows in what it serves.
 */
export function createMemoryHost(options: MemoryHostOptions = {}): MemoryHost {
  const { env = {}, files = {}, calls = new Map(), pages = {} } = options;
  const stdout: Uint8Array[] = [];
  const stderr: string[] = [];
  let clock = 0;
  return {
    env,
    stdout,
    stderr,
    async readText(path) {
      const text = Object.hasOwn(files, path) ? files[path] : undefined;
      if (text === undefined) throw new Error(`no such file: ${path}`);
      return text;
    },
    async out(bytes) {
      stdout.push(bytes);
    },
    err: (line) => void stderr.push(line),
    // Five milliseconds a reading, so an elapsed time is the same on every run and is never zero.
    now: () => (clock += 5),
    createRpc: (chains) => createMemoryRpc(Object.keys(chains), calls),
    async fetchText(url) {
      const page = Object.hasOwn(pages, url.href) ? pages[url.href] : undefined;
      if (page === undefined) throw new Error(`fetch failed: ${url.href}`);
      return page;
    },
  };
}
