import test from "node:test";
import assert from "node:assert/strict";
import { runSubtask, chooseSubtaskModel, renderSubtaskPrompt, transcriptHash } from "../src/subtask.js";
import { buildSubtaskSpec } from "../src/subtask-spec.js";
import { policy, clone } from "./helpers.js";

const parentTranscript = [
  { role: "user", content: "CANARY-PARENT-USER-7731: please refactor billing" },
  { role: "assistant", content: [{ type: "thinking", thinking: "CANARY-PARENT-THINKING-4402" }, { type: "text", text: "CANARY-PARENT-ASSISTANT-9915" }] }
];

test("child prompt is built from the spec only: parent history never reaches the runner", async () => {
  const before = transcriptHash(parentTranscript);
  let seen;
  const out = await runSubtask({
    policy, requestedTier: "economy",
    spec: { goal: "Add pagination to listItems", relevantFiles: ["src/api.js"], constraints: ["keep API stable"], findings: ["endpoint returns all rows"], acceptanceTests: ["page=2 returns page two"] },
    runner: async (x) => { seen = x; return { ok: true, output: "done" }; }
  });
  assert.equal(out.action, "run");
  assert.ok(seen.prompt.includes("Add pagination to listItems") && seen.prompt.includes("endpoint returns all rows"));
  assert.ok(!/CANARY/.test(seen.prompt) && !/CANARY/.test(JSON.stringify(seen.spec)), "no parent canary in child input");
  assert.equal(transcriptHash(parentTranscript), before, "parent transcript unchanged");
  assert.equal(out.record.contextBoundary, buildSubtaskSpec({ goal: "x" }).contextBoundary);
});

test("economy sub-task runs on the cheapest tier and is priced cold", () => {
  const spec = buildSubtaskSpec({ goal: "rename a helper", relevantFiles: ["src/util.js"] });
  const c = chooseSubtaskModel({ spec, policy });
  assert.equal(c.action, "run");
  assert.equal(c.model.tier, "economy");
  assert.notEqual(c.estimate.mode, "cache_read");
});

test("sensitive-path floor applies to sub-tasks (frontier) and cannot be lowered by the requested tier", () => {
  const spec = buildSubtaskSpec({ goal: "tidy", relevantFiles: ["src/payments/ledger.js"] });
  const c = chooseSubtaskModel({ spec, policy, requestedTier: "economy" });
  assert.equal(c.sensitive, true);
  assert.equal(c.model.tier, "frontier");
});

test("sensitive floor unavailable -> blocked, runner is never called", async () => {
  const p = clone(policy);
  for (const m of p.models) if (m.tier === "frontier") m.allowed = false;
  let called = false;
  const out = await runSubtask({ policy: p, spec: { goal: "fix auth/login.js" }, runner: async () => { called = true; return { ok: true }; } });
  assert.equal(out.action, "blocked");
  assert.equal(called, false);
});

test("sub-task prompt lists every spec section and marks empty ones", () => {
  const p = renderSubtaskPrompt(buildSubtaskSpec({ goal: "g" }));
  for (const h of ["## Goal", "## Relevant files", "## Constraints", "## Findings from the parent task", "## Acceptance tests", "(none)"]) assert.ok(p.includes(h), h);
});

test("a sub-task requires a goal", async () => {
  await assert.rejects(runSubtask({ policy, spec: { goal: " " }, runner: async () => ({}) }), /goal is required/);
});
