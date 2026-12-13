import { parseArgs } from "node:util";
import { createGateway } from "../../core/gateway.ts";
import { readRecipe } from "../../core/recipe.ts";
import { type Pins, parsePin, parsePins } from "../../core/target.ts";
// The build's validator, so the command believes exactly the endpoints a build would (#63).
import { parseChains } from "../rpc/chains.ts";
import type { Chains } from "../rpc/fetch.ts";
import type { CliHost } from "./host.ts";

const USAGE = `usage: gw44 get <url> [options]

Resolves one gateway URL from the chain, with no browser: the status line and headers go to
stderr, the body to stdout. Exits 0 for a status below 400, 1 for an error response, 2 for a
mistake in the arguments. A redirect is printed and not followed.

  --pin <chain>:<address>   the contract a one-contract gateway serves at every URL
  --config <file>           a project's gw44.json: one contract per chain, each under /<chain>/
                            With neither, and no contract in the URL, the site's own page is
                            read for the configuration its build published, and that is used.
  --chains <file>           chain id to JSON-RPC endpoints, in place of the built-in list
  --rpc <chain>=<url>       one endpoint for one chain, in place of its list; repeatable
  -h, --help

Endpoints are https, or http on loopback. GW44_CHAINS is read when --chains is absent, and
GW44_PIN and GW44_CONFIG when neither --pin nor --config is given.`;

const RPC_OVERRIDE = /^([^=]+)=(.+)$/;

/** A mistake in how the command was called: exit 2, and the message is the whole diagnosis. */
class UsageError extends Error {}

export interface CliDefaults {
  /** The endpoints used when neither `--chains` nor `GW44_CHAINS` names a file. */
  chains: Chains;
}

export interface Cli {
  /** Resolves to the exit code. Never rejects. */
  run(argv: readonly string[]): Promise<number>;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function createCli(host: CliHost, defaults: CliDefaults): Cli {
  async function readJson(path: string, what: string): Promise<unknown> {
    try {
      return JSON.parse(await host.readText(path)) as unknown;
    } catch (error) {
      throw new UsageError(`cannot read ${what} ${path}: ${message(error)}`);
    }
  }

  /* An option beats the environment for the whole setting, not per name: a `GW44_CONFIG` exported
     for some other command must not turn an explicit `--pin` into "both given". */
  async function pinsOf(pinFlag: string | undefined, configFlag: string | undefined): Promise<Pins | null> {
    const flagged = pinFlag !== undefined || configFlag !== undefined;
    if (!flagged) {
      // Set but empty is a mistake, as it is to the build (#73), not a quiet "unpinned".
      for (const name of ["GW44_PIN", "GW44_CONFIG"] as const) {
        const value = host.env[name];
        if (value !== undefined && value.trim() === "") {
          throw new UsageError(`${name} is set but empty; unset it, or give it a value`);
        }
      }
    }
    const pin = flagged ? pinFlag : host.env["GW44_PIN"];
    const config = flagged ? configFlag : host.env["GW44_CONFIG"];
    if (pin !== undefined && config !== undefined) {
      throw new UsageError("a pin and a configuration both given; pick one");
    }
    try {
      if (config !== undefined) return parsePins(await readJson(config, "configuration"));
      return pin !== undefined ? parsePin(pin) : null;
    } catch (error) {
      throw new UsageError(message(error));
    }
  }

  /* Validated whole, after the overrides are laid over it, so `--rpc` is held to the rule the file
     is: a malformed file or endpoint is the caller's mistake and must not surface as a 404. */
  async function chainsOf(path: string | undefined, overrides: readonly string[]): Promise<Chains> {
    const base = path === undefined ? defaults.chains : await readJson(path, "chains file");
    try {
      const chains: Record<string, readonly string[]> = { ...parseChains(base) };
      for (const override of overrides) {
        const [, chain, endpoint] = RPC_OVERRIDE.exec(override) ?? [];
        if (chain === undefined || endpoint === undefined) {
          throw new Error(`--rpc must be <chain>=<url>; got ${JSON.stringify(override)}`);
        }
        chains[chain] = [endpoint];
      }
      return parseChains(chains);
    } catch (error) {
      const where = path === undefined ? "" : `${path}: `;
      throw new UsageError(`${where}${message(error)}`);
    }
  }

  async function recipeOf(url: URL): Promise<Pins> {
    let page: string;
    try {
      // The site's root, not the URL asked for: a path may be a static copy a deploy published
      // beside the deployable (`embeds`), and the root is always the shell.
      page = await host.fetchText(new URL("/", url));
    } catch (error) {
      throw new UsageError(`no contract in this URL, and its page could not be read: ${message(error)}`);
    }
    let pins: Pins | null;
    try {
      pins = readRecipe(page);
    } catch (error) {
      throw new UsageError(`${url.origin} publishes a configuration that does not parse: ${message(error)}`);
    }
    if (pins === null) {
      throw new UsageError(
        `no contract in this URL, and ${url.origin} publishes no configuration; name it with --pin or --config`,
      );
    }
    const listed = Object.entries(pins.contracts).map(([chain, address]) => `${chain}:${address}`);
    host.err(`config: ${listed.join(" ")} (default ${pins.default}), read from ${url.origin}`);
    return pins;
  }

  async function get(argv: readonly string[]): Promise<number> {
    let parsed;
    try {
      parsed = parseArgs({
        args: [...argv],
        allowPositionals: true,
        options: {
          pin: { type: "string" },
          config: { type: "string" },
          chains: { type: "string" },
          rpc: { type: "string", multiple: true },
          help: { type: "boolean", short: "h" },
        },
      });
    } catch (error) {
      throw new UsageError(message(error));
    }
    const { values, positionals } = parsed;
    if (values.help === true) {
      await host.out(new TextEncoder().encode(`${USAGE}\n`));
      return 0;
    }
    const [command, arg, ...extra] = positionals;
    if (command !== "get" || arg === undefined || extra.length > 0) throw new UsageError(USAGE);
    if (!URL.canParse(arg)) throw new UsageError(`not a URL: ${JSON.stringify(arg)}`);

    const url = new URL(arg);
    let pins = await pinsOf(values.pin, values.config);
    const chains = await chainsOf(values.chains ?? host.env["GW44_CHAINS"], values.rpc ?? []);
    const rpc = host.createRpc(chains);

    const started = host.now();
    let result = await createGateway({ rpc, pins }).get(url);
    if (result.kind === "unnamed" && pins === null) {
      /* The site's own recipe. Only its contracts and framing are taken: the endpoints stay this
         command's, so a host can choose what is read — as it can for a browser, which runs its
         worker — but not whom the chain is asked through. */
      pins = await recipeOf(url);
      result = await createGateway({ rpc, pins }).get(url);
    }
    if (result.kind === "unnamed") {
      throw new UsageError("no contract in this URL; name it with --pin <chain>:<address> or --config <file>");
    }
    /* Reported, not followed: what a caller comparing bytes with the chain needs to know is that this
       URL redirects and to where, and following it would hide a redirect loop rather than show it. */
    const elapsed = (host.now() - started).toFixed(0);
    if (result.kind === "redirect") {
      host.err(`${result.status} 0 B ${elapsed} ms`);
      host.err(`location: ${result.location}`);
      return 0;
    }
    const res = result.response;
    host.err(`${res.status} ${res.body.length} B ${elapsed} ms`);
    for (const [k, v] of res.headers) host.err(`${k}: ${v}`);
    await host.out(res.body);
    return res.status < 400 ? 0 : 1;
  }

  return {
    async run(argv) {
      try {
        return await get(argv);
      } catch (error) {
        if (error instanceof UsageError) {
          host.err(error.message === USAGE ? USAGE : `gw44: ${error.message}`);
          return 2;
        }
        host.err(`gw44: ${message(error)}`);
        return 1;
      }
    },
  };
}
