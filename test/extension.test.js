import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import routedHarness from "../src/index.js";
import { modelKey } from "../src/router.js";
import { RulesEngine } from "../src/engines/rules.js";
import { extractUsage, redact } from "../src/trace.js";
import { buildReceipt } from "../src/receipt.js";
import { policy, mini, sonnet, opus } from "./helpers.js";

/** Minimal mock of the verified Pi extension surface (on / registerCommand / setModel). */
function harness({ model = mini, userText = "fix bug", setModelOk = true, pol = policy, subtaskRunner } = {}) {
  const handlers = {}, commands = {}, notes = [], switched = [];
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rh-"));
  const pi = {
    on: (n, f) => { (handlers[n] ??= []).push(f); },
    registerCommand: (n, o) => { commands[n] = o; },
    setModel: async (m) => { if (setModelOk) { switched.push(m.id); ctx.model = m; } return setModelOk; }
  };
  const ctx = {
    model, ui: { notify: (t, l) => notes.push([l, t]) },
    modelRegistry: { find: (p, id) => pol.models.find((m) => m.provider === p && m.id === id) && { provider: p, id, cost: pol.models.find((m) => m.id === id).pricesUsdPerMillion, input: ["text"] } },
    sessionManager: { getSessionId: () => "s1", getEntries: () => [{ message: { role: "user", content: userText } }] },
    getContextUsage: () => ({ tokens: 50000 }), signal: undefined
  };
  let state; routedHarness(pi, { policy: pol, engine: new RulesEngine(), outDir, subtaskRunner, onState: (s) => (state = s) });
  const emit = async (n, e = {}) => { let r; for (const f of handlers[n] ?? []) r = (await f(e, ctx)) ?? r; return r; };
  const trace = () => { const d = path.join(outDir, "traces"); return fs.existsSync(d) ? fs.readdirSync(d).flatMap((f) => fs.readFileSync(path.join(d, f), "utf8").trim().split("\n").map(JSON.parse)) : []; };
  return { emit, ctx, commands, notes, switched, state: () => state, trace, outDir };
}
const assistant = (model, usage) => ({ message: { role: "assistant", provider: "anthropic", model, usage } });

test("registers every verified hook and /route", async () => {
  const h = harness();
  assert.ok(h.commands.route);
  await h.emit("session_start");
  assert.equal(h.trace()[0].event, "router_loaded");
});
test("tool-observed payments path steps an economy session up to frontier (task text silent)", async () => {
  const h = harness({ model: mini });
  await h.emit("session_start");
  await h.emit("tool_execution_start", { toolName: "read", args: { path: "src\\payments\\ledger.ts" } });
  await h.emit("turn_start");
  assert.deepEqual(h.switched, ["claude-opus-4-6"]);
  await h.emit("agent_settled");
  const rec = h.trace().find((r) => r.action);
  assert.equal(rec.policyRule, "sensitive_path_floor"); assert.equal(rec.switchOutcome, "switched"); assert.equal(rec.sessionId, "s1");
});
test("tool_call on a sensitive path is BLOCKED while under-tier (fail closed)", async () => {
  const h = harness({ model: mini });
  const r = await h.emit("tool_call", { toolName: "edit", input: { path: "src/auth/login.ts" } });
  assert.equal(r.block, true);
  assert.equal(await h.emit("tool_call", { toolName: "edit", input: { path: "src/utils/a.ts" } }), undefined);
});
test("tool_call allowed on frontier", async () => {
  const h = harness({ model: opus });
  assert.equal(await h.emit("tool_call", { toolName: "write", input: { path: "payments/a.ts" } }), undefined);
});
test("Pi setModel failure: stay, record reason, no crash", async () => {
  const h = harness({ model: mini, setModelOk: false, userText: "edit payments/a.js" });
  await h.emit("session_start"); await h.emit("turn_start"); await h.emit("agent_settled");
  const rec = h.trace().find((r) => r.action);
  assert.equal(rec.policyRule, "pi_set_model_failed"); assert.equal(h.state().switches, 0);
});
test("message_end records actual usage and cost; missing usage stays null", async () => {
  const h = harness({ model: sonnet });
  await h.emit("turn_start");
  await h.emit("message_end", assistant("claude-sonnet-4-6", { input: 100, output: 50, cacheRead: 900, cacheWrite: 0, totalTokens: 1050, cost: { total: 0.01 } }));
  await h.emit("turn_start");
  await h.emit("message_end", assistant("claude-sonnet-4-6", undefined));
  const recs = h.trace().filter((r) => r.action);
  assert.equal(recs[0].actualUsage.cacheRead, 900); assert.equal(recs[0].actualCostUsd, 0.01);
  assert.equal(recs[1].actualUsage, null); assert.equal(recs[1].usageMissing, true);
});
test("error path: turn without assistant message still flushes its decision", async () => {
  const h = harness({ model: sonnet });
  await h.emit("turn_start"); await h.emit("turn_start");
  assert.equal(h.trace().filter((r) => r.action).length, 1);
});
test("/route on/off/pin/unpin/status/explain/history", async () => {
  const h = harness({ model: sonnet });
  const cmd = (a) => h.commands.route.handler(a, h.ctx);
  await h.emit("turn_start");
  await cmd("off"); assert.equal(h.state().enabled, false);
  const last = h.state().lastDecision; await h.emit("turn_start");
  assert.equal(h.state().pending, null); assert.equal(h.state().lastDecision, last); // disabled: no new decision
  await cmd("on"); assert.equal(h.state().enabled, true);
  await cmd("pin anthropic/claude-opus-4-6"); assert.equal(h.state().pinned, "anthropic/claude-opus-4-6"); assert.deepEqual(h.switched, ["claude-opus-4-6"]);
  await cmd("pin nope/none"); assert.match(h.notes.at(-1)[1], /not in the policy allow-list/);
  await cmd("unpin"); assert.equal(h.state().pinned, null);
  await cmd("status"); assert.match(h.notes.at(-1)[1], /Routing: ON/);
  await cmd("explain"); assert.match(h.notes.at(-1)[1], /policy: required tier/);
  await cmd("history"); assert.match(h.notes.at(-1)[1], /1\./);
});
test("pinned session is not switched by a later sensitive turn? NO: pin only blocks economics, floor edit is still blocked by tool_call", async () => {
  const h = harness({ model: mini });
  await h.commands.route.handler("pin openai/gpt-5-mini", h.ctx);
  const r = await h.emit("tool_call", { toolName: "edit", input: { path: "auth/x.ts" } });
  assert.equal(r.block, true);
});
test("compaction marks cache cold in the next estimate", async () => {
  const h = harness({ model: sonnet });
  await h.emit("turn_start"); await h.emit("message_end", assistant("claude-sonnet-4-6", { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { total: 0 } }));
  await h.emit("session_compact"); await h.emit("turn_start");
  assert.equal(h.state().compacted, true);
  assert.notEqual(h.state().lastDecision.estimates?.cacheWarm, true);
});
test("hook exceptions never propagate into Pi", async () => {
  const h = harness();
  h.ctx.getContextUsage = () => { throw new Error("boom"); };
  await h.emit("turn_start");
  assert.ok(h.trace().some((r) => r.event === "router_error"));
});
test("receipt preserves an already provider-qualified Pi model ID", async () => {
  const h = harness();
  await h.emit("message_end", {
    message: {
      role: "assistant",
      provider: "nvidia",
      model: "nvidia/nemotron-3.5-lightning-30b-a3b",
      stopReason: "stop",
      usage: { input: 100, output: 20, cacheRead: 0, cacheWrite: 0, totalTokens: 120, cost: { total: 0 } }
    }
  });
  const f = fs.readdirSync(path.join(h.outDir, "runs"))[0];
  const r = JSON.parse(fs.readFileSync(path.join(h.outDir, "runs", f), "utf8"));
  assert.equal(r.modelUsage["nvidia/nemotron-3.5-lightning-30b-a3b"].calls, 1);
  assert.equal(r.modelUsage["nvidia/nvidia/nemotron-3.5-lightning-30b-a3b"], undefined);
});

test("agent_settled writes a receipt file", async () => {
  const h = harness({ model: sonnet });
  await h.emit("turn_start");
  await h.emit("message_end", assistant("claude-sonnet-4-6", { input: 100, output: 10, cacheRead: 300, cacheWrite: 0, totalTokens: 410, cost: { total: 0.005 } }));
  await h.emit("agent_settled");
  const f = fs.readdirSync(path.join(h.outDir, "runs"))[0];
  const r = JSON.parse(fs.readFileSync(path.join(h.outDir, "runs", f), "utf8"));
  assert.equal(r.llmCalls, 1); assert.equal(r.actual.cacheHitRate, 0.75);
});

test("receipt: actual vs estimate, model breakdown, unknown stays null", () => {
  const calls = [
    { model: "anthropic/claude-sonnet-4-6", usage: { input: 1000, output: 100, cacheRead: 9000, cacheWrite: 0, cost: 0.01 } },
    { model: "openai/gpt-5-mini", usage: { input: 500, output: 50, cacheRead: 0, cacheWrite: null, cost: 0.0002 } }
  ];
  const r = buildReceipt({ calls, switches: 1, policy, wallClockMs: 5 });
  assert.equal(r.llmCalls, 2); assert.equal(r.modelUsage["openai/gpt-5-mini"].calls, 1);
  assert.ok(r.estimate.pinnedDefaultCostUsd > 0); assert.match(r.estimate.label, /ESTIMATE/);
  const none = buildReceipt({ calls: [{ model: "a/b", usage: null }], switches: 0, policy, wallClockMs: 1 });
  assert.equal(none.actual.cacheHitRate, null); assert.equal(none.estimate.pinnedDefaultCostUsd, null); assert.equal(none.callsMissingUsage, 1);
});
test("extractUsage uses Pi fields, null when absent", () => {
  assert.equal(extractUsage({}), null);
  assert.equal(extractUsage({ usage: { input: 5, output: 1 } }).cacheRead, null);
});
test("trace redaction strips key-shaped strings", () => {
  const r = redact({ a: "token sk-abcdefghijklmnop and Bearer abcdefghij1234" });
  assert.doesNotMatch(JSON.stringify(r), /sk-abcdef|abcdefghij1234/);
});

test("tool_call: mutating bash on a sensitive path is BLOCKED under-tier; read-only bash and other paths pass", async () => {
  const h = harness({ model: mini });
  const bash = (command) => h.emit("tool_call", { toolName: "bash", input: { command } });
  assert.equal((await bash("echo -n 'draft' > /tmp/payments/ledger.txt"))?.block, true);
  assert.equal((await bash("mkdir -p src/auth && touch src/auth/x.ts"))?.block, true);
  assert.equal((await bash("sed -i s/a/b/ security/policy.yml"))?.block, true);
  assert.equal((await bash("cat src/payments/ledger.ts"))?.block, undefined);
  assert.equal((await bash("grep -rn refund src/payments/"))?.block, undefined);
  assert.equal((await bash("echo hi > /tmp/notes.txt"))?.block, undefined);
});

test("a switched turn whose call errors is recorded as switched_then_call_failed", async () => {
  const h = harness({ model: mini, userText: "edit payments/a.js" });
  await h.emit("session_start"); await h.emit("turn_start");
  await h.emit("message_end", { message: { role: "assistant", provider: "anthropic", model: "claude-opus-4-6", stopReason: "error", errorMessage: "400 missing thought_signature" } });
  const rec = h.trace().find((r) => r.action === "switch");
  assert.equal(rec.switchOutcome, "switched_then_call_failed"); assert.equal(rec.actualUsage, null);
});

test("trace completeness: a completed turn's record carries every field the spec lists (null when unknown, never invented)", async () => {
  const h = harness({ model: sonnet });
  await h.emit("session_start");
  await h.emit("turn_start");
  await h.emit("message_end", assistant("claude-sonnet-4-6", { input: 100, output: 10, cacheRead: 300, cacheWrite: 0, totalTokens: 410, cost: { total: 0.005 } }));
  await h.emit("agent_settled");
  const rec = h.trace().find((r) => r.policyRule);
  for (const k of ["timestamp", "sessionId", "taskId", "engine", "engineInput", "engineOutput", "policyRule", "from", "selected", "estimates", "switchOutcome", "actualUsage", "latencyMs", "taskOutcome"]) assert.ok(k in rec, `missing ${k}`);
  assert.equal(rec.sessionId, "s1");
  assert.equal(rec.taskId, null);               // no external task id was supplied: null, not made up
  assert.equal(rec.taskOutcome, null);          // Harbor verifier result is not visible to the extension
  assert.ok(Number.isFinite(rec.latencyMs) && rec.latencyMs >= 0);
  assert.equal(rec.actualUsage.cacheRead, 300);
});


test("modelKey does not duplicate an existing provider prefix", () => {
  assert.equal(
    modelKey({ provider: "nvidia", id: "nvidia/nemotron-3.5-lightning-30b-a3b" }),
    "nvidia/nemotron-3.5-lightning-30b-a3b"
  );
});

test("modelKey adds the provider prefix when the model ID has none", () => {
  assert.equal(
    modelKey({ provider: "anthropic", id: "claude-sonnet-4-6" }),
    "anthropic/claude-sonnet-4-6"
  );
});

test("/route subtask runs a fresh-context child and leaves the parent session untouched", async () => {
  const calls = [];
  const h = harness({ model: sonnet, userText: "CANARY-PARENT-TEXT refactor billing", subtaskRunner: async (x) => { calls.push(x); return { ok: true, output: "child done" }; } });
  await h.emit("session_start");
  const entriesBefore = JSON.stringify(h.ctx.sessionManager.getEntries());
  const modelBefore = modelKey(h.ctx.model);
  await h.commands.route.handler("subtask Rename helper -- src/util.js", h.ctx);
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].prompt.includes("CANARY-PARENT-TEXT"), "parent text not in child prompt");
  assert.equal(calls[0].model.tier, "economy");
  assert.equal(JSON.stringify(h.ctx.sessionManager.getEntries()), entriesBefore, "parent transcript unchanged");
  assert.equal(modelKey(h.ctx.model), modelBefore, "parent model unchanged");
  assert.deepEqual(h.switched, [], "no parent setModel");
  const rec = h.trace().find((r) => r.event === "subtask");
  assert.equal(rec.selected, "openai/gpt-5-mini"); assert.equal(rec.ok, true);
});
test("/route subtask on a sensitive file is routed to frontier", async () => {
  const calls = [];
  const h = harness({ model: mini, subtaskRunner: async (x) => { calls.push(x); return { ok: true, output: "" }; } });
  await h.emit("session_start");
  await h.commands.route.handler("subtask Fix refund -- src/payments/refund.js", h.ctx);
  assert.equal(calls[0].model.tier, "frontier");
});
