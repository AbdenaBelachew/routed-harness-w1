import test from "node:test";
import assert from "node:assert/strict";
import { applyPolicy } from "../src/policy.js";
import { routeDecision } from "../src/router.js";
import { RulesEngine } from "../src/engines/rules.js";
import { LlmEngine } from "../src/engines/llm.js";
import { pathIsSensitive } from "../src/paths.js";
import { policy, mini, sonnet, opus, est, clone } from "./helpers.js";

const models = policy.models;
const sug = (t, confidence = 0.9) => ({ targetTier: t, reason: "x", confidence });
const go = (o) => applyPolicy({ suggestion: sug("economy"), current: opus, models, policy, estimate: () => est(0.1, 0.05), ...o });

test("allowed step-down: non-sensitive frontier -> standard (one tier), economics favour switching", () => {
  const d = go({});
  assert.equal(d.action, "switch");
  assert.equal(d.model.tier, "standard");
  assert.equal(d.steppedDownLimited, true); // economy requested, clamped to one tier
});
test("a step-down DOES lower the requested tier (engine economy from standard -> economy)", () => {
  const d = go({ current: sonnet });
  assert.equal(d.action, "switch"); assert.equal(d.model.tier, "economy");
});
test("prohibited step-down: confidence below minimum -> policy holds the current tier", () => {
  const d = go({ suggestion: sug("economy", 0.5) });
  assert.equal(d.action, "stay"); assert.equal(d.stepDownRejected, "confidence_below_minimum");
});
test("confidence exactly at the minimum is accepted", () => {
  assert.equal(go({ suggestion: sug("economy", policy.stepDownMinConfidence) }).action, "switch");
});
test("confidence does not gate step-UP", () => {
  const d = go({ current: mini, suggestion: sug("frontier", 0.1) });
  assert.equal(d.action, "switch"); assert.equal(d.model.tier, "frontier");
});
test("maxStepDownTiers=1 clamps a two-tier drop; =2 allows it", () => {
  assert.equal(go({ suggestion: sug("economy") }).model.tier, "standard");
  const p2 = { ...clone(policy), maxStepDownTiers: 2 };
  assert.equal(applyPolicy({ suggestion: sug("economy"), current: opus, models, policy: p2, estimate: () => est(0.1, 0.05) }).model.tier, "economy");
});
test("floor is applied AFTER the step-down: sensitive path keeps frontier even when engine asks economy at high confidence", () => {
  const d = go({ suggestion: sug("economy", 1), observedPaths: ["src/auth/session.js"] });
  assert.equal(d.requiredTier, "frontier"); assert.equal(d.action, "stay"); assert.equal(d.model.tier, "frontier");
});
test("cost: a step-down whose first call costs more than staying is refused", () => {
  assert.equal(go({ estimate: () => est(0.05, 0.2) }).rule, "switch_first_call_cost_exceeds_stay");
});
test("pinned and no-switch conditions hold regardless of engine", () => {
  assert.equal(go({ pinned: "anthropic/claude-opus-4-6" }).rule, "manual_pin");
  assert.equal(go({ estimate: () => est(null, 0.05) }).rule, "estimate_unavailable");
});

test("path matching: nesting, separators, case, traversal, look-alikes, multiple paths", () => {
  const cfg = policy.sensitivePaths;
  for (const p of ["payments/a.js", "src/app/payments/deep/x.js", "C:\\repo\\Auth\\login.ts", "/mnt/c/r/SECURITY/k.py", "src/x/../auth/y.js"]) assert.equal(pathIsSensitive(p, cfg), true, p);
  for (const p of ["repayments/a.js", "src/authors/a.js", "src/security-notes.md", "src/payments.js", "x/paymentsx/y.js"]) assert.equal(pathIsSensitive(p, cfg), false, p);
  const d = go({ observedPaths: ["README.md", "src/ok.js", "lib/payments/x.js"] });
  assert.equal(d.sensitive, true);
});

// Two interchangeable engines behind one interface; the SAME policy is applied to both.
const fetchOk = (obj) => async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ choices: [{ message: { content: JSON.stringify(obj) } }] }) });
async function decideWith(engine, overrides = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = fetchOk({ targetTier: "economy", reason: "llm says cheap", confidence: 0.95 });
  try {
    return await routeDecision({ engine, policy, currentModel: opus, signals: { cleanTurns: 3 }, prefixTokens: 20000, taskText: "", observedPaths: [], taskSpendUsd: 0, lastCallAt: null, compactedSinceLastCall: false, pinned: null, ...overrides });
  } finally { globalThis.fetch = real; }
}
test("rules and LLM engines are interchangeable and expose the same suggestion shape", async () => {
  const llm = new LlmEngine({ endpoint: "http://x", model: "m", requestsPerMinute: 6000, timeoutMs: 200 });
  const real = globalThis.fetch;
  globalThis.fetch = fetchOk({ targetTier: "economy", reason: "llm says cheap", confidence: 0.95 });
  try {
    for (const e of [new RulesEngine(), llm]) {
      const s = await e.decide({ currentTier: "frontier", signals: { cleanTurns: 3 }, policy, eligibleTiers: ["economy", "standard", "frontier"] });
      assert.deepEqual(Object.keys(s).sort(), ["confidence", "reason", "targetTier"]);
    }
  } finally { globalThis.fetch = real; }
});
test("same policy, either engine: sensitive floor overrides an 'economy' suggestion", async () => {
  const llm = new LlmEngine({ endpoint: "http://x", model: "m", requestsPerMinute: 6000, timeoutMs: 200 });
  for (const e of [new RulesEngine(), llm]) {
    const { decision } = await decideWith(e, { observedPaths: ["src/payments/a.js"] });
    assert.equal(decision.model.tier, "frontier", e.name);
  }
});
test("same policy, either engine: non-sensitive step-down is allowed", async () => {
  const llm = new LlmEngine({ endpoint: "http://x", model: "m", requestsPerMinute: 6000, timeoutMs: 200 });
  for (const e of [new RulesEngine(), llm]) {
    const { decision, record } = await decideWith(e, { lastCallAt: Date.now() - 600000 });
    assert.equal(decision.action, "switch", e.name); assert.equal(record.engine, e.name);
  }
});
