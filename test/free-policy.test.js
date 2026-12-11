import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadPolicy } from "../src/index.js";
import { applyPolicy, isEligible } from "../src/policy.js";
const free = loadPolicy(path.resolve(import.meta.dirname, "../policy/policy.free.json"));
const [nemo, gem] = free.models;
const sug = (t) => ({ targetTier: t, reason: "x", confidence: 1 });
const est = () => ({ stay: { totalUsd: 0.02 }, switch: { totalUsd: 0.01 } });

test("free pool: two providers from two makers, >=3x spread on BOTH input and output", () => {
  const live = free.models.filter(isEligible);
  assert.equal(live.length, 2);
  assert.equal(new Set(live.map((m) => m.provider)).size, 2);
  const p = live.map((m) => m.pricesUsdPerMillion);
  assert.ok(Math.max(...p.map((x) => x.input)) / Math.min(...p.map((x) => x.input)) >= 3);
  assert.ok(Math.max(...p.map((x) => x.output)) / Math.min(...p.map((x) => x.output)) >= 3);
});
test("free pool: paid models are disabled, never selected", () => {
  assert.ok(free.models.slice(2).every((m) => m.allowed === false && !isEligible(m)));
});
test("free pool: sensitive path forces the frontier-tier model", () => {
  const d = applyPolicy({ suggestion: sug("economy"), current: nemo, models: free.models, policy: free, estimate: est, observedPaths: ["src/payments/ledger.ts"] });
  assert.equal(d.action, "switch"); assert.equal(d.model.id, gem.id); assert.equal(d.rule, "sensitive_path_floor");
});
test("free pool: 2-tier ladder steps frontier -> economy in one step (not stuck)", () => {
  const d = applyPolicy({ suggestion: sug("economy"), current: gem, models: free.models, policy: free, estimate: est });
  assert.equal(d.action, "switch"); assert.equal(d.model.id, nemo.id); assert.equal(d.steppedDownLimited, false);
});
