import type { Rpc } from "../../core/ports.ts";
import type { SiteFs } from "../build/output.ts";
import type { Chains } from "../rpc/fetch.ts";

/**
 * Everything the command line needs from the machine it runs on. The port lives beside its one
 * consumer rather than in the core, because the core has no I/O and no use for any of it.
 */
export interface CliHost extends SiteFs {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Rejects when the path cannot be read. */
  readText(path: string): Promise<string>;
  /** The body, and nothing else, so a caller can pipe it. Resolves once the bytes are handed over. */
  out(bytes: Uint8Array): Promise<void>;
  /** One line of status, headers or diagnostics. */
  err(line: string): void;
  /** Milliseconds from an arbitrary origin; only differences are read. */
  now(): number;
  createRpc(chains: Chains): Rpc;
  /** A page's body as text. Rejects on a status that is not 2xx, or when there is no body to read. */
  fetchText(url: URL): Promise<string>;
}
