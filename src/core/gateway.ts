import type { GatewayResponse, Rpc } from "./ports.ts";
import { errorResponse, resolve } from "./resolve.ts";
import { type Frame, type Pins, type Target, parseTarget, pinnedTarget } from "./target.ts";

/** What a gateway URL comes to. A redirect is reported and never followed: that is the adapter's. */
export type GatewayResult =
  | { kind: "response"; response: GatewayResponse }
  | { kind: "redirect"; location: string; status: 302 | 308 }
  /** The URL names no contract; an adapter with a static host behind it leaves the URL to that. */
  | { kind: "unnamed" };

export interface GatewayOptions {
  rpc: Rpc;
  /** The configured contracts of a pinned gateway. Null or absent reads the contract from the URL. */
  pins?: Pins | null;
}

export interface Gateway {
  /** Never throws; a failure is a response. */
  get(url: URL): Promise<GatewayResult>;
}

/**
 * URL to result in one call: the composition every adapter outside the browser needs, so that none
 * of them decides for itself which contract a URL names or how a redirect is told from a response.
 */
export function createGateway(options: GatewayOptions): Gateway {
  const { rpc, pins = null } = options;
  const targetOf = pins === null ? parseTarget : (url: URL) => pinnedTarget(url, pins);
  // The configuration's framing setting too, so a root document's headers are a build's (#57).
  return composeGateway(rpc, targetOf, pins?.frame ?? "self");
}

/**
 * The same composition for an adapter that has already chosen how a URL names a contract. The
 * worker is that adapter: its build folds the choice to one parser, which a runtime `pins === null`
 * test would not, and both parsers would ship in every worker.
 */
export function composeGateway(rpc: Rpc, targetOf: (url: URL) => Target | null, frame: Frame): Gateway {
  return {
    async get(url) {
      try {
        const target = targetOf(url);
        if (target === null) return { kind: "unnamed" };
        if (target.redirect !== undefined) {
          return { kind: "redirect", location: target.redirect, status: target.redirectStatus ?? 308 };
        }
        return { kind: "response", response: await resolve(target, rpc, frame) };
      } catch (error) {
        // `pinnedTarget` throws for a path no configured contract answers.
        return { kind: "response", response: errorResponse(error) };
      }
    },
  };
}
