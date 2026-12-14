import { parseArgs } from "node:util";
import { createGateway } from "../../core/gateway.ts";
import { assemble, endpointsFor } from "../build/assemble.ts";
import { writeSite } from "../build/output.ts";
import type { Templates } from "../build/templates.ts";
import { readRecipe } from "../../core/recipe.ts";
import { type Pins, parsePin, parsePins } from "../../core/target.ts";
// The build's validator, so the command believes exactly the endpoints a build would (#63).
import { parseChains } from "../rpc/chains.ts";
import type { Chains } from "../rpc/fetch.ts";
import type { CliHost } from "./host.ts";

const USAGE = `usage: gw44 get <url> [options]
       gw44 build [options] [--out <dir>]

get resolves one gateway URL from the chain, with no browser: the status line and headers go to
stderr, the body to stdout. Exits 0 for a status below 400, 1 for an error response. A redirect
is printed and not followed.

build writes a gateway's deployable into --out (default dist): index.html, 404.html and
gw44-sw.js, with the endpoints and any contracts compiled in, and prints each file's SHA-256 and
size. Exits 0 once written, 1 when refused. Neither --pin nor --config is the ordinary build,
which serves any contract its URL names on every chain the chains file carries.

Both exit 2 for a mistake in the arguments.

  --pin <chain>:<address>   the contract a one-contract gateway serves at every URL
  --config <file>           a project's gw44.json: one contract per chain, each under /<chain>/
                            For get, with neither and no contract in the URL, the site's own
                            page is read for the configuration its build published.
  --chains <file>           chain id to JSON-RPC endpoints, in place of the built-in list
  --rpc <chain>=<url>       one endpoint for one chain, in place of its list; repeatable
  --out <dir>               build only: where the three files go; it holds nothing else
  -h, --help

Endpoints are https, or http on loopback. GW44_CHAINS is read when --chains is absent, GW44_PIN
and GW44_CONFIG when neither --pin nor --config is given, and GW44_OUT when --out is absent.`;

const RPC_OVERRIDE = /^([^=]+)=(.+)$/;

/** A mistake in how the command was called: exit 2, and the message is the whole diagnosis. */
class UsageError extends Error {}

export interface CliDefaults {
  /** The endpoints used when neither `--chains` nor `GW44_CHAINS` names a file. */
  chains: Chains;
  /** The compiled deployable `build` fills in. Absent where it was not compiled: then `build` refuses. */
  templates?: Templates;
}

interface GetValues {
  pin?: string | undefined;
  config?: string | undefined;
  chains?: string | undefined;
  rpc?: string[] | undefined;
}

interface BuildValues extends GetValues {
  out?: string | undefined;
}

export interface Cli {
  /** Resolves to the exit code. Never rejects. */
  run(argv: readonly string[]): Promise<number>;
}

/** The configuration and where it came from, for an error that names it. */
interface Configured {
  pins: Pins | null;
  source: string;
}

const OPTIONS = {
  pin: { type: "string" },
  config: { type: "string" },
  chains: { type: "string" },
  rpc: { type: "string", multiple: true },
  help: { type: "boolean", short: "h" },
} as const;

/** Every configured contract, and which chain `/` goes to, so the log says what was built. */
function listing(pins: Pins): string {
  const each = Object.entries(pins.contracts)
    .map(([chain, address]) => `${chain}:${address}`)
    .join(" ");
  return Object.keys(pins.contracts).length === 1 ? each : `${each}, default ${pins.default}`;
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
  async function pinsOf(pinFlag: string | undefined, configFlag: string | undefined): Promise<Configured> {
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
      if (config !== undefined) return { pins: parsePins(await readJson(config, "configuration")), source: config };
      return pin !== undefined ? { pins: parsePin(pin), source: `pin ${pin}` } : { pins: null, source: "" };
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
        // Defined, not assigned: `__proto__` must be an own key for parseChains to refuse (#143).
        Object.defineProperty(chains, chain, { value: [endpoint], enumerable: true, writable: true, configurable: true });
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

  async function get(values: GetValues, args: readonly string[]): Promise<number> {
    const [arg, ...extra] = args;
    if (arg === undefined || extra.length > 0) throw new UsageError(USAGE);
    if (!URL.canParse(arg)) throw new UsageError(`not a URL: ${JSON.stringify(arg)}`);

    const url = new URL(arg);
    let { pins } = await pinsOf(values.pin, values.config);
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

  /* The same assembly and write `make build` runs, over the same compiled templates, so a version
     of the package writes what its commit's `make build` writes. */
  async function build(values: BuildValues, args: readonly string[]): Promise<number> {
    if (args.length > 0) throw new UsageError(USAGE);
    // Set but empty is refused for the output directory as for the configuration (#73).
    const outEnv = host.env["GW44_OUT"];
    if (values.out === undefined && outEnv !== undefined && outEnv.trim() === "") {
      throw new UsageError("GW44_OUT is set but empty; unset it, or give it a value");
    }
    const out = (values.out ?? outEnv ?? "dist").replace(/\/+$/, "") || "/";
    const { pins, source } = await pinsOf(values.pin, values.config);
    const chains = await chainsOf(values.chains ?? host.env["GW44_CHAINS"], values.rpc ?? []);
    if (defaults.templates === undefined) {
      throw new Error("this gw44 carries no compiled templates; in its repository, run make build");
    }
    let endpoints: Chains;
    try {
      endpoints = endpointsFor(chains, pins, source);
    } catch (error) {
      throw new UsageError(message(error));
    }
    const lines = await writeSite(host, out, assemble(defaults.templates, endpoints, pins));
    const head = pins === null ? `built ${out}/:` : `built ${out}/ (pinned to ${listing(pins)}):`;
    await host.out(new TextEncoder().encode([head, ...lines.map((l) => `  ${l}`)].join("\n") + "\n"));
    return 0;
  }

  async function dispatch(argv: readonly string[]): Promise<number> {
    let parsed;
    try {
      parsed = parseArgs({
        args: [...argv],
        allowPositionals: true,
        options: { ...OPTIONS, out: { type: "string" } },
      });
    } catch (error) {
      throw new UsageError(message(error));
    }
    const { values, positionals } = parsed;
    if (values.help === true) {
      await host.out(new TextEncoder().encode(`${USAGE}\n`));
      return 0;
    }
    const [command, ...args] = positionals;
    if (command === "build") return build(values, args);
    if (command !== "get") throw new UsageError(USAGE);
    if (values.out !== undefined) throw new UsageError("--out is an option of build, not of get");
    return get(values, args);
  }

  return {
    async run(argv) {
      try {
        return await dispatch(argv);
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
