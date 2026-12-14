import { hexToBytes } from "../../core/abi.ts";
import { GatewayError } from "../../core/errors.ts";
import { type Rpc, RpcRevert } from "../../core/ports.ts";

/** Chain id to its JSON-RPC endpoints, tried in order. */
export type Chains = Readonly<Record<string, readonly string[]>>;

export interface FetchRpcOptions {
  timeoutMs?: number;
  /** Cap on one JSON-RPC response body. The document arrives hex-encoded, so twice its size. */
  maxBytes?: number;
  fetch?: typeof fetch;
}

interface JsonRpcReply {
  result?: unknown;
  error?: { code?: unknown; message?: unknown; data?: unknown };
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const text = new TextDecoder();
  let out = "";
  let seen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + text.decode();
    seen += value.length;
    if (seen > maxBytes) {
      await reader.cancel();
      throw new EndpointFailure("too large");
    }
    out += text.decode(value, { stream: true });
  }
}

/** Why one endpoint gave no answer, in the word the final error shows for it (#124). */
class EndpointFailure extends Error {}

/** `AbortSignal.timeout` where the engine has it; an `AbortController` and a timer where it does not,
 *  so an old engine gets the same bound rather than every endpoint "failing" before a request (#97). */
function timeoutSignal(ms: number): { signal: AbortSignal; done: () => void } {
  if (typeof AbortSignal.timeout === "function") return { signal: AbortSignal.timeout(ms), done: () => {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

/** The final error, naming each endpoint's host and why it failed. The hosts come from the build's
 *  chains file, which is compiled into the public worker, never from the visitor's URL. */
function noAnswer(chain: string, failures: [host: string, why: string][]): GatewayError {
  const each = failures.map(([host, why]) => `${host} (${why})`).join(", ");
  const blocked = failures.every(([, why]) => why === "unreachable")
    ? "; this device could not connect to any of them, and a VPN, DNS filter or ad blocker is the common cause"
    : "";
  return new GatewayError("upstream", `no RPC endpoint for chain ${chain} answered: ${each}${blocked}`);
}

function hostOf(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "an endpoint";
  }
}

/** A revert is the contract's answer; every other JSON-RPC error is the endpoint's problem. */
function isRevert(error: NonNullable<JsonRpcReply["error"]>): boolean {
  return error.code === 3 || (typeof error.message === "string" && /revert/i.test(error.message));
}

/**
 * JSON-RPC over `fetch`, with ordered failover. Limits: one endpoint's word is taken as the chain's;
 * there is no quorum and no proof verification.
 *
 * `timeoutMs` bounds **one** endpoint, not the call. The endpoints are tried in order and nothing
 * spans the list, so with `n` endpoints a single `call` can take up to `n × timeoutMs` before it
 * throws `upstream` — at the defaults, two endpoints that never answer cost 20 s. Callers that need
 * a deadline across the whole list must impose it themselves; a budget here is M04's, not this
 * adapter's.
 */
export function createFetchRpc(chains: Chains, options: FetchRpcOptions = {}): Rpc {
  const { timeoutMs = 10_000, maxBytes = 16 * 1024 * 1024 } = options;
  const send = options.fetch ?? fetch;

  /* Each stage throws its own `EndpointFailure`, so the word is decided where the failure is known
     rather than guessed afterwards from an error's type, which differs between engines. A request
     the signal aborted is a timeout whatever the engine rejected with. */
  async function callOne(endpoint: string, to: string, data: string): Promise<Uint8Array> {
    const { signal, done } = timeoutSignal(timeoutMs);
    try {
      return await callWith(signal, endpoint, to, data);
    } finally {
      done();
    }
  }

  async function callWith(signal: AbortSignal, endpoint: string, to: string, data: string): Promise<Uint8Array> {
    /* `unreachable` only before a response: it is the word the VPN-or-filter hint keys on, and a
       body cut off after the headers means a connection was made. */
    const lost = (before: boolean): EndpointFailure =>
      new EndpointFailure(signal.aborted ? "timed out" : before ? "unreachable" : "dropped");
    let res: Response;
    try {
      res = await send(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
        signal,
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw lost(true);
    }
    /* A non-2xx body is not an answer, whatever it contains. Without this, a 429 or a 500 whose
       body happened to be JSON-RPC-shaped would be believed and failover would not happen. */
    if (!res.ok) throw new EndpointFailure(`HTTP ${res.status}`);
    let text: string;
    try {
      text = await readCapped(res, maxBytes);
    } catch (error) {
      if (error instanceof EndpointFailure) throw error;
      throw lost(false);
    }
    let reply: JsonRpcReply;
    try {
      reply = JSON.parse(text) as JsonRpcReply;
    } catch {
      throw new EndpointFailure("not JSON-RPC");
    }
    // `null` parses, and reading `.error` from it would throw outside any stage.
    if (typeof reply !== "object" || reply === null) throw new EndpointFailure("not JSON-RPC");
    if (reply.error) {
      if (isRevert(reply.error)) throw new RpcRevert();
      throw new EndpointFailure("rpc error");
    }
    if (typeof reply.result !== "string") throw new EndpointFailure("no result");
    try {
      return hexToBytes(reply.result);
    } catch {
      throw new EndpointFailure("not hex");
    }
  }

  return {
    supports: (chain) => (chains[chain]?.length ?? 0) > 0,
    async call(chain, to, data) {
      const endpoints = chains[chain] ?? [];
      if (endpoints.length === 0) throw new GatewayError("unknown-chain", `chain ${chain} is not configured`);
      const failures: [string, string][] = [];
      for (const endpoint of endpoints) {
        try {
          return await callOne(endpoint, to, data);
        } catch (error) {
          if (error instanceof RpcRevert) throw error;
          // Kept, not thrown: the next endpoint is the handling, and the reason goes in the final error.
          failures.push([hostOf(endpoint), error instanceof EndpointFailure ? error.message : "failed"]);
        }
      }
      throw noAnswer(chain, failures);
    },
  };
}
