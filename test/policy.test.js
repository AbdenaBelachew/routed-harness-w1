import test from "node:test";
import assert from "node:assert/strict";
import { applyPolicy } from "../src/policy.js";

const models = [
  { provider: "p1", id: "cheap", tier: "economy", allowed: true, pricesUsdPerMillion: { input: 1, cacheRead: .1, cacheWrite: 1.25 } },
  { provider: "p2", id: "frontier", tier: "frontier", allowed: true, pricesUsdPerMillion: { input: 10, cacheRead: 1, cacheWrite: 12.5 } }
];
const policy = { sensitivePaths: ["payments/", "auth/"], sensitiveMinimumTier: "frontier", taskCostCeilingUsd: 2 };

test("sensitive path floor overrides an economy engine suggestion", () => {
  const current = models[0];
  const decision = applyPolicy({
    suggestion: { targetTier: "economy", reason: "untrusted", confidence: 1 },
    current, models, policy,
    estimates: { stay: { totalUsd: .01 }, switch: { totalUsd: .02 } },
    taskText: "Please edit payments/ledger.js"
  });
  assert.equal(decision.action, "switch");
  assert.equal(decision.model.id, "frontier");
  assert.equal(decision.rule, "sensitive_path_floor");
});

test("cost ceiling blocks switching", () => {
  const decision = applyPolicy({
    suggestion: { targetTier: "frontier", reason: "step-up", confidence: .9 },
    current: models[0], models, policy,
    estimates: { stay: { totalUsd: .01 }, switch: { totalUsd: .02 } },
    taskSpendUsd: 2.1,
    taskText: "update readme"
  });
  assert.equal(decision.action, "stay");
  assert.equal(decision.rule, "task_cost_ceiling_reached");
});
