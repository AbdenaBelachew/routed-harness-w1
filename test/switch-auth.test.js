// Gemini <-> NVIDIA switching against a mock of Pi's runtime auth semantics (mocked credentials only; no network).
// Mirrors verified Pi 1.8.0 behaviour: extension setModel() returns false when the provider has no configured auth;
// session.setModel() throws "No API key for <provider>/<id>" when checkAuth fails. A REAL-Pi check is in evidence/ (Docker).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import routedHarness, { loadPolicy } from "../src/index.js";
import { RulesEngine } from "../src/engines/rules.js";

const free = loadPolicy(path.resolve(import.meta.dirname, "../policy/policy.free.json"));
const [nemoCfg, gemCfg] = free.models;
const FAKE = { NVIDIA_API_KEY: "test-nvidia-credential-not-real", GEMINI_API_KEY: "test-gemini-credential-not-real" };
const ENV_FOR = { nvidia: "NVIDIA_API_KEY", google: "GEMINI_API_KEY" };
const rtModel = (cfg) => ({ provider: cfg.provider, id: cfg.id, cost: cfg.pricesUsdPerMillion, input: ["text"], contextWindow: 1000000 });
const nemo = rtModel(nemoCfg), gem = rtModel(gemCfg);

function mount({ env = FAKE, start = gem, behaviour = {}, registry = [nemo, gem], hasAuthApi = true } = {}) {
  const handlers = {}, commands = {}, notes = [], setCalls = [];
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rh-auth-"));
  const ctx = {
    model: start, ui: { notify: (t, l) => notes.push([l, t]) },
    modelRegistry: {
      find: (p, id) => registry.find((m) => m.provider === p && m.id === id),
      ...(hasAuthApi ? { hasConfiguredAuth: (m) => Boolean(env[ENV_FOR[m.provider]]) } : {})
    },
    sessionManager: { getSessionId: () => "s", getEntries: () => [{ message: { role: "user", content: "tidy the repo" } }] },
    getContextUsage: () => ({ tokens: 20000 })
  };
  const pi = {
    on: (n, f) => { (handlers[n] ??= []).push(f); },
    registerCommand: (n, o) => { commands[n] = o; },
    setModel: async (m) => {
      setCalls.push(m.id);
      if (behaviour.throws) throw new Error(behaviour.throws);
      if (behaviour.returnsFalse) return false;
      if (!env[ENV_FOR[m.provider]]) return false;      // real Pi: hasConfiguredAuth() false -> false
      ctx.model = m; return true;
    }
  };
  routedHarness(pi, { policy: free, engine: new RulesEngine(), outDir });
  const emit = async (n, e = {}) => { for (const f of handlers[n] ?? []) await f(e, ctx); };
  const trace = () => { const d = path.join(outDir, "traces"); return fs.existsSync(d) ? fs.readdirSync(d).flatMap((f) => fs.readFileSync(path.join(d, f), "utf8").trim().split("\n").map(JSON.parse)) : []; };
  const cleanTurns = async (n) => { for (let i = 0; i < n; i++) await emit("turn_end", { toolResults: [] }); };
  const lastDecision = () => trace().filter((r) => r.policyRule).at(-1);
  const last = async () => { await emit("agent_settled"); return lastDecision(); };
  return { ctx, emit, commands, notes, setCalls, trace, cleanTurns, lastDecision, last, outDir };
}

test("NVIDIA + Gemini credentials present: automatic Gemini -> NVIDIA switch, active model really changes", async () => {
  const h = mount();
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "switched");
  assert.equal(`${h.ctx.model.provider}/${h.ctx.model.id}`, `${nemoCfg.provider}/${nemoCfg.id}`);
});

test("switching back: a sensitive path observed on NVIDIA forces the switch back to Gemini", async () => {
  const h = mount();
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal(h.ctx.model.provider, "nvidia");
  await h.emit("tool_execution_start", { toolName: "edit", args: { path: "src/payments/ledger.js" } });
  await h.emit("turn_start");
  assert.equal((await h.last()).policyRule, "sensitive_path_floor");
  assert.equal((await h.last()).switchOutcome, "switched");
  assert.equal(h.ctx.model.provider, "google");
});

test("NVIDIA key missing: model is not proposed, no setModel attempt, Gemini stays, reason is traced", async () => {
  const h = mount({ env: { GEMINI_API_KEY: FAKE.GEMINI_API_KEY } });
  await h.emit("session_start"); await h.cleanTurns(3);
  for (let i = 0; i < 3; i++) await h.emit("turn_start");
  assert.equal(h.setCalls.length, 0);
  assert.equal(h.ctx.model.provider, "google");
  const d = (await h.last());
  assert.equal(d.action, "stay");
  assert.ok(d.unavailableModels.some((x) => x.startsWith("nvidia/") && x.endsWith(":no_auth")), JSON.stringify(d.unavailableModels));
  assert.ok(!JSON.stringify(h.trace()).includes("failed_no_auth"), "no repeated failed switches");
});

test("sensitive floor model without credentials: fail closed (blocked), no silent downgrade", async () => {
  const h = mount({ env: { NVIDIA_API_KEY: FAKE.NVIDIA_API_KEY }, start: nemo });      // Gemini (frontier) has no key
  await h.emit("session_start");
  await h.emit("tool_execution_start", { toolName: "edit", args: { path: "auth/login.js" } });
  await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "blocked_fail_closed");
  assert.equal(h.ctx.model.provider, "nvidia");
  assert.ok(h.notes.some(([l]) => l === "error"));
});

test("invalid credentials (Pi throws 'No API key'): classified as auth failure, detail kept, no crash, key-shaped text redacted", async () => {
  const h = mount({ behaviour: { throws: "No API key for nvidia/x (sent nvapi-ABCDEFGH12345678 and AIzaSyA1B2C3D4E5F6G7H8I9J0K1L2)" } });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  const d = (await h.last());
  assert.equal(d.switchOutcome, "failed_no_auth"); assert.equal(d.policyRule, "pi_set_model_failed");
  assert.match(d.switchError, /No API key/);
  const raw = JSON.stringify(h.trace());
  assert.ok(!raw.includes("nvapi-ABCDEFGH12345678") && !raw.includes("AIzaSyA1B2C3D4E5F6G7H8I9J0K1L2"), "secret-shaped text must be redacted");
  assert.equal(h.ctx.model.provider, "google");
});

test("setModel rejected although Pi reports credentials: failed_set_model_rejected (not mislabelled as auth)", async () => {
  const h = mount({ behaviour: { returnsFalse: true } });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "failed_set_model_rejected");
});

test("unexpected error from setModel: failed_set_model_error, session continues", async () => {
  const h = mount({ behaviour: { throws: "socket hang up" } });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "failed_set_model_error");
  assert.equal(h.ctx.model.provider, "google");
});

test("model missing from Pi registry: failed_not_in_registry, stay", async () => {
  const h = mount({ registry: [gem] });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal(h.setCalls.length, 0);
  assert.notEqual((await h.last()).switchOutcome, "switched");
  assert.equal(h.ctx.model.provider, "google");
});

test("Pi without hasConfiguredAuth(): behaves as before (attempt the switch, classify from the result)", async () => {
  const h = mount({ hasAuthApi: false });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "switched");
  const k = mount({ hasAuthApi: false, env: { GEMINI_API_KEY: FAKE.GEMINI_API_KEY } });
  await k.emit("session_start"); await k.cleanTurns(3); await k.emit("turn_start");
  assert.equal((await k.last()).switchOutcome, "failed_no_auth");
});

test("failure and recovery: key appears later -> the next decision switches", async () => {
  const env = { GEMINI_API_KEY: FAKE.GEMINI_API_KEY };
  const h = mount({ env });
  await h.emit("session_start"); await h.cleanTurns(3); await h.emit("turn_start");
  assert.equal(h.ctx.model.provider, "google");
  env.NVIDIA_API_KEY = FAKE.NVIDIA_API_KEY;                   // credentials become visible to Pi's runtime
  await h.emit("turn_start");
  assert.equal((await h.last()).switchOutcome, "switched");
  assert.equal(h.ctx.model.provider, "nvidia");
});

test("/route pin to NVIDIA: works with credentials and suspends automatic switching", async () => {
  const h = mount();
  await h.emit("session_start");
  await h.commands.route.handler(`pin ${nemoCfg.provider}/${nemoCfg.id}`, h.ctx);
  assert.equal(h.ctx.model.provider, "nvidia");
  await h.cleanTurns(3); await h.emit("turn_start");           // would step down / switch if not pinned
  const d = await h.last();
  assert.equal(d.policyRule, "manual_pin"); assert.equal(d.action, "stay");
  assert.equal(h.ctx.model.provider, "nvidia");
});

test("/route pin to NVIDIA without credentials: clear error, not pinned, model unchanged", async () => {
  const h = mount({ env: { GEMINI_API_KEY: FAKE.GEMINI_API_KEY } });
  await h.emit("session_start");
  await h.commands.route.handler(`pin ${nemoCfg.provider}/${nemoCfg.id}`, h.ctx);
  assert.equal(h.ctx.model.provider, "google");
  assert.ok(h.notes.some(([l, t]) => l === "error" && /failed_no_auth/.test(t) && /credentials/.test(t)), JSON.stringify(h.notes));
  assert.ok(!h.notes.some(([l]) => l === "success"));
});

test("Gemini authentication unaffected: Gemini-only session routes normally", async () => {
  const h = mount({ env: { GEMINI_API_KEY: FAKE.GEMINI_API_KEY } });
  await h.emit("session_start"); await h.emit("turn_start");
  assert.equal(h.ctx.model.provider, "google");
  assert.equal((await h.last()).action, "stay");
});
