import test from "node:test";
import assert from "node:assert/strict";
import { estimateNextCall, priceCall } from "../src/switch-cost.js";
import { routeDecision } from "../src/router.js";
import { RulesEngine } from "../src/engines/rules.js";
import { policy, mini, sonnet, opus } from "./helpers.js";

// The brief's example, in frontier-price token-equivalents: 60k warm prefix, read 0.05x, write 1.25x, target 1/5 the price.
test("brief example: stay 3,000 vs switch 15,000 token-equivalents (5x for that call)", () => {
  const frontier = { provider: "p", id: "f", pricesUsdPerMillion: { input: 1, output: 0, cacheRead: 0.05, cacheWrite: 1.25 }, cache: { supported: true, writeSurcharge: true, warmMs: 300000 } };
  const cheap = { provider: "q", id: "c", pricesUsdPerMillion: { input: 0.2, output: 0, cacheRead: 0.01, cacheWrite: 0.25 }, cache: { supported: true, writeSurcharge: true, warmMs: 300000 } };
  const e = estimateNextCall({ prefixTokens: 60000, current: frontier, candidate: cheap, lastCallAt: 1000, now: 2000, defaultWarmMs: 300000 });
  assert.equal(e.cacheWarm, true);
  assert.ok(Math.abs(e.stay.totalUsd * 1e6 - 3000) < 1e-6);
  assert.ok(Math.abs(e.switch.totalUsd * 1e6 - 15000) < 1e-6);
  assert.ok(Math.abs(e.switch.totalUsd / e.stay.totalUsd - 5) < 1e-9);
  assert.equal(typeof e.breakEvenCalls, "number"); // later calls recover the penalty: (15000-3000)/(3000-600) = 5 calls, +1 for the switch call
  assert.equal(e.breakEvenCalls, 6);
});
test("cold cache at 60k: switching is cheaper than re-writing the frontier cache", () => {
  const e = estimateNextCall({ prefixTokens: 60000, current: opus, candidate: sonnet, lastCallAt: 0, now: 10 * 60 * 1000, defaultWarmMs: 300000 });
  assert.equal(e.cacheWarm, false); assert.ok(e.switch.totalUsd < e.stay.totalUsd); assert.equal(e.breakEvenCalls, 0);
});
test("same-model estimate has no break-even; missing price keeps break-even null (never 0)", () => {
  assert.equal(estimateNextCall({ prefixTokens: 1000, current: opus, candidate: opus, lastCallAt: 0, now: 1, defaultWarmMs: 3e5 }).breakEvenCalls, null);
  const noPrice = { ...sonnet, pricesUsdPerMillion: { input: 3, output: 15, cacheRead: 0.3 } };
  const e = estimateNextCall({ prefixTokens: 1000, current: opus, candidate: noPrice, lastCallAt: 0, now: 1, defaultWarmMs: 3e5 });
  assert.equal(e.switch.totalUsd, null); assert.equal(e.breakEvenCalls, null);
});
test("cache-unsupported provider is priced uncached; OpenAI-style zero write premium is priced at input rate", () => {
  const nc = { provider: "n", id: "n", pricesUsdPerMillion: { input: 0.05, output: 0.16, cacheRead: 0.01, cacheWrite: 0 }, cache: { supported: false } };
  assert.equal(priceCall({ model: nc, prefixTokens: 1e6, warm: true, expectedOutputTokens: 0 }).mode, "uncached");
  assert.equal(priceCall({ model: mini, prefixTokens: 1e6, warm: false, expectedOutputTokens: 0 }).mode, "uncached_no_write_premium");
});
test("every decision record is schema v1 with decisionId, routingLevel, nested policy and switchEconomics", async () => {
  const { record } = await routeDecision({ engine: new RulesEngine(), policy, currentModel: opus, signals: { cleanTurns: 3 }, prefixTokens: 20000, taskText: "", observedPaths: [], taskSpendUsd: 0, lastCallAt: null, compactedSinceLastCall: false, pinned: null });
  assert.equal(record.schemaVersion, 1); assert.match(record.decisionId, /^[0-9a-f-]{36}$/); assert.equal(record.routingLevel, "call");
  for (const k of ["version", "rule", "requestedTier", "finalTier", "floor", "stepDownAllowed"]) assert.ok(k in record.policy, k);
  for (const k of ["prefixTokens", "cacheState", "stayEstimateUsd", "switchEstimateUsd", "breakEvenCalls"]) assert.ok(k in record.switchEconomics, k);
});
