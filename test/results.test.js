import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const script = path.resolve("scripts/results-from-receipts.mjs");

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "results-"));
  fs.writeFileSync(path.join(dir, "HELDOUT.md"), "1. `task__one`\n2. `task__two`\n");
  const trial = (arm, id, result, receipt) => {
    const t = path.join(dir, "runs", arm, id, "harbor-jobs", "job", "trial");
    fs.mkdirSync(t, { recursive: true });
    fs.writeFileSync(path.join(t, "result.json"), JSON.stringify(result));
    if (receipt) {
      const r = path.join(dir, "runs", arm, id, "receipts");
      fs.mkdirSync(r, { recursive: true });
      fs.writeFileSync(path.join(r, "x-receipt.json"), JSON.stringify(receipt));
    }
  };
  return { dir, trial };
}
const run = (dir) => spawnSync(process.execPath, [script], { cwd: dir, encoding: "utf8" });
const done = (reward, cost) => ({
  finished_at: "t",
  agent_execution: { started_at: "t" },
  verifier_result: { rewards: { reward } },
  agent_result: { cost_usd: cost, n_input_tokens: 100, n_cache_tokens: 10, n_output_tokens: 5 },
});

test("pass/fail comes from the verifier reward; costs are summed only where recorded", () => {
  const { dir, trial } = fixture();
  trial("A", "task__one", done(1, 0.5));
  trial("A", "task__two", done(0, null));
  const r = run(dir);
  assert.match(r.stdout, /task__one` \| PASS; cost \$0\.5000/);
  assert.match(r.stdout, /task__two` \| FAIL; cost NOT RECORDED/);
  assert.match(r.stdout, /\| A \| 2\/2 \| 1 \| \$0\.5000 \| 1 \|/);
});

test("missing cells print NOT RUN and the script exits non-zero", () => {
  const { dir } = fixture();
  const r = run(dir);
  assert.match(r.stdout, /NOT RUN \| NOT RUN \| NOT RUN/);
  assert.equal(r.status, 1);
});

test("an unfinished trial is never counted as a result", () => {
  const { dir, trial } = fixture();
  trial("B", "task__one", { finished_at: null });
  const r = run(dir);
  assert.match(r.stdout, /NOT FINISHED/);
  assert.match(r.stdout, /\| B \| 0\/2 \| 0 \|/);
});

test("two trials for one cell are flagged AMBIGUOUS, not averaged", () => {
  const { dir, trial } = fixture();
  trial("A", "task__one", done(1, 0.1));
  const t2 = path.join(dir, "runs", "A", "task__one", "harbor-jobs", "job2", "trial");
  fs.mkdirSync(t2, { recursive: true });
  fs.writeFileSync(path.join(t2, "result.json"), JSON.stringify(done(0, 0.1)));
  assert.match(run(dir).stdout, /AMBIGUOUS/);
});

test("Best cells show receipt switch counts; a missing receipt is reported", () => {
  const { dir, trial } = fixture();
  trial("Best", "task__one", done(1, 0.2), { llmCalls: 7, switches: 1, failedCalls: 0, final: true });
  trial("Best", "task__two", done(1, 0.2));
  const out = run(dir).stdout;
  assert.match(out, /7 calls; 1 switches; 0 failed/);
  assert.match(out, /receipt MISSING/);
});

test("a trial whose agent never started is NOT RUN, never a FAIL", () => {
  const { dir, trial } = fixture();
  trial("A", "task__one", { finished_at: "t", agent_execution: null, exception_info: { exception_type: "RuntimeError" }, verifier_result: null });
  const r = run(dir);
  assert.match(r.stdout, /NOT RUN \(environment failure: RuntimeError/);
  assert.match(r.stdout, /\| A \| 0\/2 \| 0 \|/);
});
