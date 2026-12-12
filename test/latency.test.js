import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadPolicy } from "../src/index.js";
import { applyPolicy } from "../src/policy.js";
const free = loadPolicy(path.resolve(import.meta.dirname, "../policy/policy.free.json"));
const [nemo, gem] = free.models;
const key = (m) => `${m.provider}/${m.id}`;
const sug = (t) => ({ targetTier: t, reason: "x", confidence: 1 });
const est = () => ({ stay: { totalUsd: 0.02 }, switch: { totalUsd: 0.01 } });
const run = (over) => applyPolicy({ suggestion: sug("economy"), current: gem, models: free.models, policy: free, estimate: est, ...over });

test("latency target is enforced in the shipped policies", () => {
  assert.equal(free.latencyEnforcement, "enforced");
  assert.equal(loadPolicy().latencyEnforcement, "enforced");
  assert.ok(Number.isFinite(free.latencyTargetMs));
});
test("current model measured over the target + a measured-fast eligible alternative -> switch (latency_target_exceeded)", () => {
  const d = run({ current: nemo, suggestion: sug("economy"), observedLatencyMs: { [key(nemo)]: free.latencyTargetMs + 1, [key(gem)]: 1000 } });
  assert.equal(d.action, "switch"); assert.equal(d.rule, "latency_target_exceeded"); assert.equal(d.model.id, gem.id);
  assert.equal(d.latency.targetMs, free.latencyTargetMs);
});
test("current model over the target but no measured-fast alternative -> stays (no guessing)", () => {
  const d = run({ current: nemo, suggestion: sug("economy"), observedLatencyMs: { [key(nemo)]: free.latencyTargetMs + 1 } });
  assert.equal(d.action, "stay"); assert.equal(d.rule, "already_on_candidate");
});
test("candidate measured over the target is rejected when no measured-fast alternative exists", () => {
  const d = run({ current: nemo, suggestion: sug("frontier"), observedLatencyMs: { [key(gem)]: free.latencyTargetMs + 5000 } });
  assert.equal(d.action, "stay"); assert.equal(d.rule, "candidate_latency_exceeds_target");
});
test("unknown latency is never treated as a breach", () => {
  const d = run({ current: nemo, suggestion: sug("frontier"), observedLatencyMs: {} });
  assert.notEqual(d.rule, "candidate_latency_exceeds_target");
});
test("advisory mode (not 'enforced') never blocks on latency", () => {
  const d = run({ current: nemo, suggestion: sug("frontier"), policy: { ...free, latencyEnforcement: "advisory" }, observedLatencyMs: { [key(gem)]: 10 ** 9 } });
  assert.notEqual(d.rule, "candidate_latency_exceeds_target");
});
test("sensitive floor outranks latency: slow floor model is still forced", () => {
  const d = run({ current: nemo, suggestion: sug("economy"), observedPaths: ["src/payments/x.ts"], observedLatencyMs: { [key(gem)]: 10 ** 9 } });
  assert.equal(d.action, "switch"); assert.equal(d.rule, "sensitive_path_floor");
});
test("cost ceiling outranks latency: no latency-driven switch once the ceiling is reached", () => {
  const d = run({ current: nemo, suggestion: sug("frontier"), taskSpendUsd: free.taskCostCeilingUsd, observedLatencyMs: { [key(gem)]: 10 ** 9 } });
  assert.equal(d.rule, "task_cost_ceiling_reached");
});
