import test from "node:test";
import assert from "node:assert/strict";
import { estimateNextCall, ratesFor, priceCall } from "../src/switch-cost.js";
import { mini, sonnet, opus, clone } from "./helpers.js";
const base = { now: 100_000, defaultWarmMs: 300000, expectedOutputTokens: 0 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !~ ${b}`);

test("warm same-provider stay uses cache read; switch pays Anthropic cache-write premium", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 60000, current: sonnet, candidate: opus, lastCallAt: 90_000 });
  assert.equal(r.cacheWarm, true);
  close(r.stay.totalUsd, 0.018);        // 60k * $0.30/M
  close(r.switch.totalUsd, 0.375);      // 60k * $6.25/M cache write
  assert.equal(r.switch.mode, "cache_write");
});
test("cold/expired cache: stay pays cache write again, not read", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 60000, current: sonnet, candidate: opus, lastCallAt: 100_000 - 400_000 });
  assert.equal(r.cacheWarm, false);
  assert.equal(r.stay.mode, "cache_write");
  close(r.stay.totalUsd, 0.225);
});
test("OpenAI cacheWrite=0 means no premium: cold target is priced at INPUT rate, never $0", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 60000, current: opus, candidate: mini, lastCallAt: 90_000 });
  assert.equal(r.crossProvider, true);
  assert.equal(r.switch.mode, "uncached_no_write_premium");
  close(r.switch.totalUsd, 0.015);      // 60k * $0.25/M
  assert.ok(r.switch.totalUsd > 0);
});
test("provider switch: previous provider's warm cache is not reused", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 100000, current: sonnet, candidate: mini, lastCallAt: 99_000 });
  assert.equal(r.cacheWarm, true);              // stay is warm
  assert.equal(r.switch.mode !== "cache_read", true);
});
test("same-provider model switch is still cold on the new model", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 1000, current: sonnet, candidate: opus, lastCallAt: 99_000 });
  assert.notEqual(r.switch.mode, "cache_read");
});
test("cache unsupported: everything at input rate, no cache read/write", () => {
  const m = clone(sonnet); m.cache = { supported: false };
  const p = priceCall({ model: m, prefixTokens: 1e6, warm: true, expectedOutputTokens: 0 });
  assert.equal(p.mode, "uncached"); close(p.inputUsd, 3);
});
test("output-token estimate is included and labelled as an assumption", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 0, current: sonnet, candidate: opus, lastCallAt: 99_000, expectedOutputTokens: 1000 });
  close(r.stay.outputUsd, 0.015); close(r.switch.outputUsd, 0.025);
  assert.ok(r.assumptions.some((a) => a.includes("estimate only")));
});
test("compaction since last call forces cold even if recent", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 1000, current: sonnet, candidate: opus, lastCallAt: 99_999, compactedSinceLastCall: true });
  assert.equal(r.cacheWarm, false);
});
test("unknown cache lifetime falls back to policy default and says so", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 1000, current: mini, candidate: mini, lastCallAt: 99_000 });
  assert.equal(r.cacheWarm, true);
  assert.ok(r.assumptions.some((a) => a.includes("lifetime unknown")));
});
test("large context applies catalog price tier when present", () => {
  const m = clone(sonnet); m.pricesUsdPerMillion.tiers = [{ inputTokensAbove: 200000, input: 6, cacheRead: 0.6, cacheWrite: 7.5 }];
  assert.equal(ratesFor(m, 100000).input, 3);
  assert.equal(ratesFor(m, 300000).input, 6);
});
test("cost-saving switch (frontier->economy, cold) is cheaper than staying", () => {
  const r = estimateNextCall({ ...base, prefixTokens: 80000, current: opus, candidate: mini, lastCallAt: null });
  assert.ok(r.switch.totalUsd < r.stay.totalUsd);
});
test("missing price stays null, never 0", () => {
  const m = { provider: "x", id: "y", pricesUsdPerMillion: {}, cache: { supported: true, writeSurcharge: false } };
  assert.equal(priceCall({ model: m, prefixTokens: 10, warm: false, expectedOutputTokens: 0 }).totalUsd, null);
});
