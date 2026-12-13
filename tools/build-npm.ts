// Builds what the npm package carries, into npm/lib/: the `gw44` command, the library entry and its types.
// Separate from tools/build.ts on purpose: that one composes what a visitor's browser runs and
// gates it at three files; nothing here reaches a browser.
//   node tools/build-npm.ts
// The package is npm/: its own package.json and README, so the repository's README never ships.
import { execFileSync } from "node:child_process";
import { chmod, copyFile, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { type BuildOptions, build } from "esbuild";

// `npm publish` runs this from npm/ through `prepack`; every path below is from the repository root.
process.chdir(`${import.meta.dirname}/..`);
const out = "npm/lib";
/* Not minified: a package a reader installs is a package a reader can open, and the size that
   matters is the worker's, which this is not. */
const shared: BuildOptions = {
  // Said outright: esbuild reads the working directory when it is imported, before the chdir above.
  absWorkingDir: process.cwd(),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  legalComments: "none",
  logLevel: "warning",
};

await rm(out, { recursive: true, force: true });
await Promise.all([
  build({
    ...shared,
    entryPoints: ["src/adapters/cli/bin.ts"],
    outfile: `${out}/cli.js`,
    banner: { js: "#!/usr/bin/env node" },
  }),
  build({ ...shared, entryPoints: ["src/index.ts"], outfile: `${out}/index.js` }),
]);
await chmod(`${out}/cli.js`, 0o755);
// npm packs a licence only from the package's own directory.
await copyFile("LICENSE", "npm/LICENSE");

/* The sources import with `.ts`, which Node runs directly, and the compiler copies that specifier
   into a declaration file unchanged, where a consumer's compiler finds no such file. */
execFileSync("npx", ["tsc", "-p", "tsconfig.lib.json"], { stdio: "inherit" });
const types = `${out}/types`;
for (const name of await readdir(types, { recursive: true })) {
  if (!name.endsWith(".d.ts")) continue;
  const text = await readFile(`${types}/${name}`, "utf8");
  await writeFile(`${types}/${name}`, text.replace(/(from "\.{1,2}\/[^"]+)\.ts"/g, '$1.js"'));
}
console.log(`built ${out}/cli.js, ${out}/index.js and ${out}/types/`);
