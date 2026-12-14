/**
 * The deployable's three parts compiled once, with markers where a build's chains and contracts go,
 * so that building a site is substitution and needs no bundler. A worker and a boot script are
 * compiled for each kind of build, because the bundler drops the URL parser a build does not use
 * (`src/adapters/sw/config.ts`); a pinned pair carries both markers, a plain pair the chains alone.
 *
 * The same templates serve `make build` and the published `gw44 build`, so a version of the package
 * writes the files its commit's `make build` writes.
 */
export interface Templates {
  readonly shell: string;
  readonly plain: TemplatePair;
  readonly pinned: TemplatePair;
}

export interface TemplatePair {
  readonly sw: string;
  readonly boot: string;
}

/** Free identifiers the compiler leaves in place, each read once in `config.ts`. */
export const CHAINS_MARKER = "__GW44_CHAINS__";
export const PINS_MARKER = "__GW44_PINS__";
