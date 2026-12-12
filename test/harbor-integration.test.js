// Harbor + Pi integration: CONFIG-LEVEL tests (no Harbor, no Docker, no provider is started here).
// A real Harbor run is a separate manual step: see README "Harbor integration" and KNOWN_GAPS.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import routedHarness from "../src/index.js";
import { RulesEngine } from "../src/engines/rules.js";
import { policy, mini } from "./helpers.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const job = JSON.parse(fs.readFileSync(path.join(root, "harbor", "job.example.json"), "utf8"));
const py = fs.readFileSync(path.join(root, "harbor", "routed_pi.py"), "utf8");
const piVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).devDependencies["@earendil-works/pi-coding-agent"];

test("job config: custom Pi agent class, pinned Pi version, container-side trace dir", () => {
  const a = job.agents[0];
  assert.equal(a.import_path, "routed_pi:RoutedPi");
  assert.equal(a.kwargs.version, piVersion, "Harbor must expect the same Pi the tests ran against");
  assert.equal(a.kwargs.skip_install, true, "use the Pi baked into the image; no nvm download from GitHub per trial");
  assert.equal(a.env.ROUTER_TRACE_OUT, "/out");
  assert.ok(a.env.ROUTER_POLICY.startsWith("policy/"), "policy path is repo-relative");
});

test("job config: extension path in the adapter subclass equals a mounted container path", () => {
  const m = py.match(/DEFAULT_EXTENSION_PATH = "([^"]+)"/);
  assert.ok(m, "routed_pi.py declares DEFAULT_EXTENSION_PATH");
  const ext = m[1];
  assert.ok(ext.startsWith("/"), "container path, not a host path");
  const mounted = job.environment.mounts.find((x) => ext.startsWith(x.target + "/"));
  assert.ok(mounted, `${ext} must be under a mount target`);
  assert.equal(mounted.read_only, true, "code is mounted read-only");
  assert.match(py, /--extension/);
  assert.match(py, /def build_cli_flags/);
});

test("job config: extension prerequisites (src, policy, package.json) are mounted; outputs writable; nothing else leaks", () => {
  const targets = Object.fromEntries(job.environment.mounts.map((x) => [x.target, x]));
  for (const t of ["/opt/routed-harness/src", "/opt/routed-harness/policy", "/opt/routed-harness/package.json"]) assert.equal(targets[t]?.read_only, true, t);
  for (const t of ["/out/traces", "/out/runs"]) { assert.ok(targets[t], t); assert.notEqual(targets[t].read_only, true, `${t} must be writable`); }
  const blob = JSON.stringify(job);
  assert.ok(!/\.env\b/.test(blob), "never mount .env");
  assert.ok(!/[A-Za-z]:[\\/]/.test(blob.replace(/<REPO>/g, "")), "no Windows drive paths in the committed config");
  for (const x of job.environment.mounts) assert.notEqual(x.source, "<REPO>", "never mount the whole repo (it holds .env)");
  assert.ok(!/(sk-[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|nvapi-)/.test(blob), "no keys in config");
});

test("the extension runs from ONLY the mounted files (no node_modules, no other repo file)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rh-mount-"));
  fs.cpSync(path.join(root, "src"), path.join(tmp, "src"), { recursive: true });
  fs.cpSync(path.join(root, "policy"), path.join(tmp, "policy"), { recursive: true });
  fs.copyFileSync(path.join(root, "package.json"), path.join(tmp, "package.json"));
  const url = pathToFileURL(path.join(tmp, "src", "index.js")).href;
  const code = `const m = await import(${JSON.stringify(url)}); const p = m.loadPolicy(); if (typeof m.default !== "function" || !p.models?.length) process.exit(3); console.log("ok " + p.version);`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: os.tmpdir(), encoding: "utf8", env: { PATH: process.env.PATH } });
  assert.equal(r.status, 0, r.stderr);
  const free = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: os.tmpdir(), encoding: "utf8", env: { PATH: process.env.PATH, ROUTER_POLICY: "policy/policy.free.json" } });
  assert.equal(free.status, 0, free.stderr);
  assert.match(free.stdout, /free/);
});

function mount({ outDir, sessionId }) {
  const handlers = {};
  const pi = { on: (n, f) => { (handlers[n] ??= []).push(f); }, registerCommand() {}, setModel: async () => true };
  const ctx = { model: mini, ui: { notify() {} }, modelRegistry: { find: () => undefined }, sessionManager: { getSessionId: () => sessionId, getEntries: () => [] }, getContextUsage: () => ({ tokens: 1000 }) };
  routedHarness(pi, { policy, engine: new RulesEngine(), outDir });
  return async (n, e = {}) => { for (const f of handlers[n] ?? []) await f(e, ctx); };
}

test("receipts are one file per session (two tasks on the same day must not overwrite each other)", async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rh-"));
  for (const sid of ["task-a", "task-b"]) { const emit = mount({ outDir, sessionId: sid }); await emit("session_start"); await emit("agent_settled"); }
  const files = fs.readdirSync(path.join(outDir, "runs"));
  assert.equal(files.length, 2, files.join(","));
  const ids = files.map((f) => JSON.parse(fs.readFileSync(path.join(outDir, "runs", f), "utf8")).sessionId).sort();
  assert.deepEqual(ids, ["task-a", "task-b"]);
});

test("unsafe characters in a session id cannot escape the runs directory", async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rh-"));
  const emit = mount({ outDir, sessionId: "../../evil/x" });
  await emit("session_start"); await emit("agent_settled");
  assert.equal(fs.readdirSync(path.join(outDir, "runs")).length, 1);
  assert.ok(!fs.existsSync(path.join(outDir, "..", "evil")));
});

test("unwritable output dir is reported (stderr + trace flag), not silently swallowed", async () => {
  const blocker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rh-")), "afile");
  fs.writeFileSync(blocker, "x");           // a FILE where a directory is needed
  const errs = []; const orig = console.error; console.error = (...a) => errs.push(a.join(" "));
  try { const emit = mount({ outDir: path.join(blocker, "out"), sessionId: "s" }); await emit("session_start"); }
  finally { console.error = orig; }
  assert.ok(errs.some((l) => /not writable/.test(l) && /ROUTER_TRACE_OUT/.test(l)), errs.join("|"));
});

test("a receipt exists after a completed call even if agent_settled never fires (Harbor timeout kill)", async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rh-"));
  const handlers = {};
  const pi = { on: (n, f) => { (handlers[n] ??= []).push(f); }, registerCommand() {}, setModel: async () => true };
  const ctx = { model: mini, ui: { notify() {} }, modelRegistry: { find: () => undefined }, sessionManager: { getSessionId: () => "killed", getEntries: () => [] }, getContextUsage: () => ({ tokens: 1000 }) };
  routedHarness(pi, { policy, engine: new RulesEngine(), outDir });
  const emit = async (n, e = {}) => { for (const f of handlers[n] ?? []) await f(e, ctx); };
  await emit("session_start"); await emit("turn_start");
  await emit("message_end", { message: { role: "assistant", provider: mini.provider, model: mini.id, stopReason: "toolUse", usage: { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, totalTokens: 110, cost: { total: 0.001 } } } });
  // no agent_settled: the process is killed here
  const f = fs.readdirSync(path.join(outDir, "runs"));
  assert.equal(f.length, 1);
  const r = JSON.parse(fs.readFileSync(path.join(outDir, "runs", f[0]), "utf8"));
  assert.equal(r.llmCalls, 1); assert.equal(r.final, false);
  await emit("agent_settled");
  assert.equal(JSON.parse(fs.readFileSync(path.join(outDir, "runs", f[0]), "utf8")).final, true);
});

test("smoke task image: built on the project image (Pi pinned by the lockfile), no per-trial GitHub/nvm download, no secrets copied", () => {
  const df = fs.readFileSync(path.join(root, "harbor", "smoke", "rh-smoke", "environment", "Dockerfile"), "utf8");
  const code = df.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
  const base = fs.readFileSync(path.join(root, "docker", "Dockerfile"), "utf8");
  const compose = fs.readFileSync(path.join(root, "docker", "compose.yaml"), "utf8");
  const tag = compose.match(/image:\s*(routed-harness:[\w.]+)/)?.[1];
  assert.ok(tag, "compose names the project image");
  assert.match(code, new RegExp(`^FROM ${tag.replace(/\./g, "\\.")}\\s*$`, "m"), "smoke image extends the project image built from current source");
  assert.match(base, /npm ci/, "Pi comes from the lockfile in the base image");
  assert.match(piVersion, /^\d+\.\d+\.\d+$/, "Pi is an exact pinned version, not a range");
  assert.ok(!/raw\.githubusercontent|nvm-sh|install\.sh/.test(code), "no GitHub/nvm download");
  assert.match(code, /\.nvm\/nvm\.sh/, "shim for the adapter's hard-coded '. ~/.nvm/nvm.sh'");
  assert.ok(!/\bCOPY\b|\bADD\b|\.env/.test(code), "nothing from the repo (or .env) is copied into the image");
});
