import type { Site } from "./assemble.ts";

/** The deployable is these three files and nothing else; `gw44-sw.js` holds scope `/` at the root. */
export const EXPECTED = ["404.html", "gw44-sw.js", "index.html"] as const;

/** What writing a site needs from the machine. Paths are joined with `/`. */
export interface SiteFs {
  /** The names in `dir`, which is created first if absent. */
  ensureDir(dir: string): Promise<string[]>;
  writeText(path: string, text: string): Promise<void>;
  readBytes(path: string): Promise<Uint8Array>;
}

const hex = (bytes: ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Writes the three files into `out` and returns one line per file, sorted by name: its SHA-256, its
 * size and its name. Refuses before writing when `out` holds anything else (#74).
 */
export async function writeSite(fs: SiteFs, out: string, site: Site): Promise<string[]> {
  const strays = (await fs.ensureDir(out)).filter((n) => !(EXPECTED as readonly string[]).includes(n)).sort();
  if (strays.length > 0) {
    throw new Error(`${out}/ holds ${strays.join(", ")}; the deployable is only ${EXPECTED.join(", ")}; empty it, or build into another directory`);
  }
  await Promise.all([
    fs.writeText(`${out}/gw44-sw.js`, site.sw),
    fs.writeText(`${out}/index.html`, site.page),
    // GitHub Pages serves 404.html for unknown paths; S3 and CloudFront are pointed at index.html.
    fs.writeText(`${out}/404.html`, site.page),
  ]);
  /* The hashes are of the files read back rather than of the strings above: what a reader wants to
     reproduce is the artefact, and a hash of the value in memory would not catch a write that
     changed it. The directory is listed again for the same reason. */
  const names = (await fs.ensureDir(out)).sort();
  if (names.join(",") !== EXPECTED.join(",")) {
    throw new Error(`${out}/ holds ${names.join(", ")} after the write; expected ${EXPECTED.join(", ")}`);
  }
  const lines: string[] = [];
  for (const name of names) {
    const bytes = await fs.readBytes(`${out}/${name}`);
    const digest = hex(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
    lines.push(`${digest}  ${String(bytes.length).padStart(7)}  ${name}`);
  }
  return lines;
}
