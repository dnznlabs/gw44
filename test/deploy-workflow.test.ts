// The only test either deploy workflow has (#109). Each case runs a step's own `run:` body, cut out
// of `deploy-pages.yml` by step name, so a step renamed or rewritten fails the extraction rather
// than passing against a stale copy. Offline: `gh` is a stub on PATH and `sleep` a no-op.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const WORKFLOW = readFileSync(".github/workflows/deploy-pages.yml", "utf8").split("\n");

/** The `run: |` block of the step named `name`, dedented. Read as text, as devbox-version.test.ts
 *  reads the workflows, because parsing YAML would add a dependency. */
function runBody(name: string): string {
  const at = WORKFLOW.findIndex((line) => line.trim() === `- name: ${name}`);
  assert.notEqual(at, -1, `deploy-pages.yml has no step named "${name}"`);
  const stepIndent = WORKFLOW[at]!.indexOf("-");
  let run = -1;
  for (let i = at + 1; i < WORKFLOW.length; i++) {
    const line = WORKFLOW[i]!;
    if (line.trim() !== "" && line.search(/\S/) <= stepIndent) break;
    if (/^\s+run: \|\s*$/.test(line)) {
      run = i;
      break;
    }
  }
  assert.notEqual(run, -1, `step "${name}" has no run: | block`);
  const body: string[] = [];
  let indent = -1;
  for (let i = run + 1; i < WORKFLOW.length; i++) {
    const line = WORKFLOW[i]!;
    if (line.trim() === "") {
      body.push("");
      continue;
    }
    const own = line.search(/\S/);
    if (indent === -1) indent = own;
    if (own < indent) break;
    body.push(line.slice(indent));
  }
  return body.join("\n");
}

interface Ran {
  status: number | null;
  out: string;
}

function bash(script: string, env: Record<string, string>, cwd: string): Ran {
  const r = spawnSync("bash", ["-c", script], { cwd, env: { PATH: process.env["PATH"] ?? "", ...env }, encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
}

function scratch(): string {
  return mkdtempSync(join(tmpdir(), "gw44-deploy-"));
}

const SHA = "0123456789abcdef0123456789abcdef01234567";
const HASH = "a".repeat(64);
const BUILD_LOG = `gw44 build: pinned to 1:0x${"1".repeat(40)}\n  ${HASH} 8000 gw44-sw.js\n  ${"b".repeat(64)} 9000 index.html\n  ${"c".repeat(64)} 9000 404.html\n`;

function inputs(env: Record<string, string>): Ran {
  return bash(runBody("Exactly one of gw44-version and gw44-ref, and either one exact"), env, scratch());
}

test("the input guard refuses both, neither, a range and a short ref", () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ GW44_VERSION: "0.3.0", GW44_REF: SHA }, /both given/],
    [{ GW44_VERSION: "", GW44_REF: "" }, /neither/],
    [{ GW44_VERSION: "^0.3.0", GW44_REF: "" }, /exact version/],
    [{ GW44_VERSION: "", GW44_REF: SHA.slice(0, 7) }, /full 40-character/],
    [{ GW44_VERSION: "", GW44_REF: "main" }, /full 40-character/],
  ];
  for (const [env, said] of cases) {
    const r = inputs(env);
    assert.equal(r.status, 1, `${JSON.stringify(env)} was accepted`);
    assert.match(r.out, said);
  }
});

test("the input guard accepts an exact version and a full commit", () => {
  // Controls: a guard that refused everything would satisfy the test above alone.
  assert.equal(inputs({ GW44_VERSION: "0.3.0", GW44_REF: "" }).status, 0);
  assert.equal(inputs({ GW44_VERSION: "", GW44_REF: SHA }).status, 0);
});

test("the files guard refuses an empty or missing config or chains, and accepts both present", () => {
  const dir = scratch();
  writeFileSync(join(dir, "gw44.json"), "{}");
  writeFileSync(join(dir, "chains.json"), "{}");
  const step = runBody("The configuration and chains files must exist");

  const refused = bash(step, { CONFIG: "", CHAINS: "chains.json" }, dir);
  assert.equal(refused.status, 1);
  assert.match(refused.out, /CONFIG is empty/);
  const missing = bash(step, { CONFIG: "gw44.json", CHAINS: "nope.json" }, dir);
  assert.equal(missing.status, 1);
  assert.match(missing.out, /CHAINS names no file/);

  assert.equal(bash(step, { CONFIG: "gw44.json", CHAINS: "chains.json" }, dir).status, 0);
});

test("the pin guard refuses an unpinned build and accepts a pinned one", () => {
  const step = runBody("The build must be pinned");
  const dir = scratch();
  writeFileSync(join(dir, "build.log"), "gw44 build: every chain in chains.json\n");
  const refused = bash(step, { RUNNER_TEMP: dir }, dir);
  assert.equal(refused.status, 1);
  assert.match(refused.out, /not pinned/);

  writeFileSync(join(dir, "build.log"), BUILD_LOG);
  assert.equal(bash(step, { RUNNER_TEMP: dir }, dir).status, 0);
});

test("the hash guard refuses a difference, and accepts no expect or the build's own lines", () => {
  const step = runBody("The hashes must be the ones expected");
  const dir = scratch();
  writeFileSync(join(dir, "build.log"), BUILD_LOG);
  const own = BUILD_LOG.split("\n").slice(1).join("\n");

  const refused = bash(step, { RUNNER_TEMP: dir, EXPECT: own.replace(HASH, "d".repeat(64)) }, dir);
  assert.equal(refused.status, 1);
  assert.match(refused.out, /does not match expect/);

  assert.equal(bash(step, { RUNNER_TEMP: dir, EXPECT: "" }, dir).status, 0);
  // Pasted with other whitespace, as a caller would from a log.
  const pasted = bash(step, { RUNNER_TEMP: dir, EXPECT: own.replace(/^ +/gm, "\t") }, dir);
  assert.equal(pasted.status, 0, pasted.out);
});

/** A `gh` that answers the run's artifact list from a script of responses, one per call, the last
 *  repeating; `fail` makes the call exit 1. By-id reads answer from `byId`. */
function stubGh(listing: string[], byId: string): { dir: string; env: Record<string, string> } {
  const dir = scratch();
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(join(dir, "listing"), listing.join("\n") + "\n");
  writeFileSync(join(dir, "byid"), byId);
  writeFileSync(
    join(bin, "gh"),
    `#!/usr/bin/env bash
case "$2" in
  */actions/artifacts/*)
    [ "$(cat "$STUB/byid")" = fail ] && { echo "HTTP 404" >&2; exit 1; }
    echo "$(cat "$STUB/byid")"; exit 0 ;;
esac
n=$(( $(cat "$STUB/n" 2>/dev/null || echo 0) + 1 )); echo $n > "$STUB/n"
answer=$(sed -n "\${n}p" "$STUB/listing"); [ -z "$answer" ] && answer=$(tail -1 "$STUB/listing")
[ "$answer" = fail ] && { echo "HTTP 502" >&2; exit 1; }
# --jq is applied by the real gh; the stub returns what the expression would.
if [ "$3" = --jq ]; then echo "$answer"; else echo "{\\"total_count\\": $answer}"; fi
`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  writeFileSync(join(bin, "sleep"), "#!/bin/sh\n");
  chmodSync(join(bin, "sleep"), 0o755);
  return {
    dir,
    env: {
      PATH: `${bin}:${process.env["PATH"] ?? ""}`,
      STUB: dir,
      GITHUB_REPOSITORY: "o/r",
      RUN_ID: "1",
      ARTIFACT_ID: "42",
    },
  };
}

function wait(listing: string[], byId = "github-pages 100B expired=false expires=x"): Ran & { calls: number } {
  const { dir, env } = stubGh(listing, byId);
  const r = bash(runBody("Wait until the artifact is listable"), env, dir);
  const calls = Number(readFileSync(join(dir, "n"), "utf8"));
  return { ...r, calls };
}

test("the artifact wait returns at once when the artifact is listable", () => {
  const r = wait(["1"]);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls, 1);
});

test("the artifact wait keeps asking until the artifact is listable", () => {
  const r = wait(["0", "0", "0", "1"]);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls, 4);
  assert.match(r.out, /after about 9s/);
});

test("the artifact wait gives up after 20 tries and says the uploaded id does not answer", () => {
  const r = wait(["0"], "fail");
  assert.equal(r.status, 1);
  assert.match(r.out, /never became listable/);
  assert.match(r.out, /reported success and left nothing/);
});

test("the artifact wait gives up and reports the id when it answers", () => {
  const r = wait(["0"]);
  assert.equal(r.status, 1);
  assert.match(r.out, /github-pages 100B expired=false/);
  assert.doesNotMatch(r.out, /left nothing/);
});

test("the artifact wait refuses a run with two artifacts", () => {
  const r = wait(["2"]);
  assert.equal(r.status, 1);
  assert.match(r.out, /has 2 github-pages artifacts/);
  assert.equal(r.calls, 1);
});

test("the artifact wait treats a failing call as not yet listable", () => {
  const r = wait(["fail"]);
  assert.equal(r.status, 1);
  assert.match(r.out, /the artifacts call failed, treating it as not yet listable/);
  assert.match(r.out, /never became listable/);
});
