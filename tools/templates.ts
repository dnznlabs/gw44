// Compiles the deployable's templates (`src/adapters/build/templates.ts`): the one use of esbuild on
// the path to a site. `tools/build.ts` compiles them for `make build`, and `tools/build-npm.ts`
// compiles them into the package, so both write a site through the same substitution.
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import type { TemplatePair, Templates } from "../src/adapters/build/templates.ts";

const root = `${import.meta.dirname}/..`;

async function bundle(entry: string, pinned: boolean): Promise<string> {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    write: false,
    legalComments: "none",
    /* `__GW44_CHAINS__` is left undefined, and so is `__GW44_PINS__` in a pinned pair: the compiler
       keeps a free identifier as it is, and that identifier is the marker a build replaces. The
       boolean is folded here, so each pair carries one URL parser and not two. */
    define: pinned ? { __GW44_PINNED__: "true" } : { __GW44_PINNED__: "false", __GW44_PINS__: "null" },
  });
  const file = result.outputFiles[0];
  if (file === undefined) throw new Error(`no output for ${entry}`);
  return file.text;
}

async function pair(pinned: boolean): Promise<TemplatePair> {
  const [sw, boot] = await Promise.all([
    bundle("src/adapters/sw/sw.ts", pinned),
    bundle("src/adapters/sw/boot.ts", pinned),
  ]);
  return { sw, boot };
}

export async function compileTemplates(): Promise<Templates> {
  const [shell, plain, pinned] = await Promise.all([
    readFile(`${root}/src/adapters/sw/shell.html`, "utf8"),
    pair(false),
    pair(true),
  ]);
  return { shell, plain, pinned };
}
