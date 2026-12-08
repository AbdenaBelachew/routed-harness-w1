import test from "node:test";
import assert from "node:assert/strict";
import { estimateNextCall } from "../src/switch-cost.js";

test("warm cache compares cached stay with target cache-write cost", () => {
  const current = { pricesUsdPerMillion: { input: 3, cacheRead: 0.3 } };
  const candidate = { pricesUsdPerMillion: { input: 1, cacheRead: 0.1, cacheWrite: 1.25 } };
  const result = estimateNextCall({
    prefixTokens: 60000, current, candidate,
    lastCallAt: 1000, now: 2000, cacheWarmMs: 300000
  });
  assert.equal(result.cacheWarm, true);
  assert.equal(result.stay.totalUsd, 0.018);
  assert.equal(result.switch.totalUsd, 0.075);
});

test("cold cache uses uncached input for stay", () => {
  const current = { pricesUsdPerMillion: { input: 3, cacheRead: 0.3 } };
  const candidate = { pricesUsdPerMillion: { input: 1, cacheRead: 0.1, cacheWrite: 1.25 } };
  const result = estimateNextCall({
    prefixTokens: 60000, current, candidate,
    lastCallAt: 0, now: 500000, cacheWarmMs: 300000
  });
  assert.equal(result.cacheWarm, false);
  assert.equal(result.stay.totalUsd, 0.18);
});
