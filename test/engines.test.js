import test from "node:test";
import assert from "node:assert/strict";
import { RulesEngine } from "../src/engines/rules.js";
import { LlmEngine } from "../src/engines/llm.js";
import { FallbackEngine } from "../src/engines/fallback.js";
import { validateSuggestion } from "../src/engines/interface.js";
import { policy } from "./helpers.js";

const rules = new RulesEngine();
const run = (signals, currentTier = "standard") => rules.decide({ currentTier, signals, policy });

test("one signal alone does not step up", async () => assert.equal((await run({ recentToolFailure: true })).targetTier, "standard"));
test("two independent signals step up to frontier", async () => assert.equal((await run({ recentToolFailure: true, repeatedFileEdits: true })).targetTier, "frontier"));
test("high context utilization counts as a signal", async () =>
  assert.equal((await run({ noProgressTurns: 2, contextUtilization: 0.9 })).targetTier, "frontier"));
test("step-down after configured clean turns", async () => assert.equal((await run({ cleanTurns: 3 })).targetTier, "economy"));
test("schema validation rejects bad tier / confidence", () => {
  assert.throws(() => validateSuggestion({ targetTier: "gold", reason: "x", confidence: 1 }));
  assert.throws(() => validateSuggestion({ targetTier: "economy", reason: "x", confidence: 1.5 }));
  assert.throws(() => validateSuggestion({ targetTier: "economy", confidence: 0.5 }));
});

const withFetch = async (impl, fn) => { const real = globalThis.fetch; globalThis.fetch = impl; try { return await fn(); } finally { globalThis.fetch = real; } };
const ok = (obj) => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ choices: [{ message: { content: JSON.stringify(obj) } }] }) });
const llm = (o = {}) => new LlmEngine({ endpoint: "http://x", model: "m", requestsPerMinute: 6000, maxRetries: 2, timeoutMs: 200, ...o });
const input = { currentTier: "standard", signals: {}, eligibleTiers: ["economy"], policy };

test("LLM engine parses valid JSON", async () =>
  withFetch(async () => ok({ targetTier: "frontier", reason: "r", confidence: 0.9 }), async () =>
    assert.equal((await llm().decide(input)).targetTier, "frontier")));
test("LLM engine retries 429 honouring Retry-After then succeeds", async () => {
  let n = 0;
  await withFetch(async () => (++n < 2 ? { ok: false, status: 429, headers: new Headers({ "retry-after": "0" }) } : ok({ targetTier: "economy", reason: "r", confidence: 0.5 })),
    async () => { assert.equal((await llm().decide(input)).targetTier, "economy"); assert.equal(n, 2); });
});
test("LLM schema violation falls back to rules engine and records why", async () =>
  withFetch(async () => ok({ targetTier: "godmode", reason: "r", confidence: 1 }), async () => {
    const s = await new FallbackEngine(llm(), rules).decide({ ...input, signals: { cleanTurns: 3 } });
    assert.equal(s.engine, "rules"); assert.match(s.fallbackReason, /targetTier/);
  }));
test("LLM timeout falls back (no crash)", async () =>
  withFetch((_u, o) => new Promise((_r, rej) => o.signal.addEventListener("abort", () => rej(new Error("aborted")))), async () => {
    const s = await new FallbackEngine(llm({ timeoutMs: 50 }), rules).decide(input);
    assert.equal(s.engine, "rules"); assert.ok(s.fallbackReason);
  }));
test("LLM persistent 500 falls back after retries", async () => {
  let n = 0;
  await withFetch(async () => { n++; return { ok: false, status: 500, headers: new Headers({ "retry-after": "0" }) }; }, async () => {
    const s = await new FallbackEngine(llm(), rules).decide(input);
    assert.equal(s.engine, "rules"); assert.equal(n, 3);
  });
});
test("unconfigured LLM engine falls back", async () => {
  const s = await new FallbackEngine(new LlmEngine({}), rules).decide(input);
  assert.equal(s.engine, "rules");
});
