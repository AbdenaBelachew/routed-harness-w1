// Builds the RESULTS table from RAW run output, keyed to the IDs in HELDOUT.md. Prints markdown to stdout; never invents a cell.
//
// Source of truth per cell (arm = A | B | Best, scripts/run-heldout.sh layout):
//   runs/<arm>/<taskId>/harbor-jobs/<job>/<trial>/result.json   Harbor trial: verifier reward, tokens, cost_usd, exception
//   runs/<arm>/<taskId>/receipts/*-receipt.json                  Best only: plugin receipt (model mix, switches, cache hit rate)
// Pass/fail is the Harbor verifier reward and nothing else. A missing file prints NOT RUN; a missing field prints NOT RECORDED.
// Exit code 1 if any cell is not final, so a report cannot be published half-filled by accident.
import fs from "node:fs";
import path from "node:path";

const ids = [...fs.readFileSync("HELDOUT.md", "utf8").matchAll(/^\d+\.\s+`([^`]+)`/gm)].map((m) => m[1]);
const arms = ["A", "B", "Best"];
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (v) => (v === null ? "NOT RECORDED" : `$${v.toFixed(4)}`);

function trialResults(dir) {
  const out = [];
  const jobsDir = path.join(dir, "harbor-jobs");
  if (!fs.existsSync(jobsDir)) return out;
  for (const job of fs.readdirSync(jobsDir)) {
    const jd = path.join(jobsDir, job);
    if (!fs.statSync(jd).isDirectory()) continue;
    for (const t of fs.readdirSync(jd)) {
      const f = path.join(jd, t, "result.json");
      if (fs.existsSync(f)) out.push(JSON.parse(fs.readFileSync(f, "utf8")));
    }
  }
  return out;
}

function cell(arm, id) {
  const dir = path.join("runs", arm, id);
  const trials = trialResults(dir);
  if (trials.length === 0) return { state: "NOT RUN", text: "NOT RUN" };
  if (trials.length > 1) return { state: "AMBIGUOUS", text: `AMBIGUOUS (${trials.length} trials; protocol allows one)` };
  const t = trials[0];
  if (!t.finished_at) return { state: "RUNNING", text: "NOT FINISHED" };
  if (!t.agent_execution?.started_at) return { state: "NOT_RUN", text: `NOT RUN (environment failure: ${t.exception_info?.exception_type ?? "unknown"}; agent never started)` };
  const rewards = t.verifier_result?.rewards;
  const reward = rewards ? num(rewards.reward ?? Object.values(rewards)[0]) : null;
  const ar = t.agent_result ?? {};
  const cost = num(ar.cost_usd), tin = num(ar.n_input_tokens), tcache = num(ar.n_cache_tokens), tout = num(ar.n_output_tokens);
  const exc = t.exception_info?.exception_type ?? null;
  const verdict = reward === null ? "NO VERDICT" : reward >= 1 ? "PASS" : "FAIL";
  let extra = "";
  let calls = null, switches = null, failed = null;
  if (arm === "Best") {
    const rd = path.join(dir, "receipts");
    const files = fs.existsSync(rd) ? fs.readdirSync(rd).filter((f) => f.endsWith("-receipt.json")) : [];
    const rec = files.length === 1 ? JSON.parse(fs.readFileSync(path.join(rd, files[0]), "utf8")) : null;
    if (!rec) extra = `; receipt ${files.length === 0 ? "MISSING" : "AMBIGUOUS"}`;
    else {
      calls = rec.llmCalls; switches = rec.switches; failed = rec.failedCalls;
      extra = `; ${rec.llmCalls} calls; ${rec.switches} switches; ${rec.failedCalls} failed${rec.final ? "" : "; receipt NOT FINAL"}`;
    }
  }
  const text = `${verdict}; cost ${money(cost)}; tok in/cache/out ${tin ?? "?"}/${tcache ?? "?"}/${tout ?? "?"}${exc ? `; ${exc}` : ""}${extra}`;
  return { state: "DONE", verdict, reward, cost, tin, tcache, tout, exc, calls, switches, failed, text };
}

const grid = Object.fromEntries(ids.map((id) => [id, Object.fromEntries(arms.map((a) => [a, cell(a, id)]))]));

console.log(`| Task | ${arms.join(" | ")} |\n|---|${arms.map(() => "---").join("|")}|`);
for (const id of ids) console.log(`| \`${id}\` | ${arms.map((a) => grid[id][a].text).join(" | ")} |`);

console.log("\n| Arm | Done | Passed | Cost (sum over cells with a recorded cost) | Cells missing a cost |\n|---|---|---|---|---|");
let incomplete = 0;
for (const a of arms) {
  const cs = ids.map((id) => grid[id][a]);
  const done = cs.filter((c) => c.state === "DONE");
  incomplete += cs.length - done.length;
  const withCost = done.filter((c) => c.cost !== null);
  console.log(`| ${a} | ${done.length}/${ids.length} | ${done.filter((c) => c.verdict === "PASS").length} | ${money(withCost.length ? withCost.reduce((s, c) => s + c.cost, 0) : null)} | ${done.length - withCost.length} |`);
}
console.log("\nCost is Harbor's `agent_result.cost_usd` (Pi-computed from catalog rates; free-tier calls are not billed). A pass rate is only comparable across arms when every arm is Done on every task.");
if (incomplete) { console.error(`${incomplete} cell(s) not DONE`); process.exitCode = 1; }
