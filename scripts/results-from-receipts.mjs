// Builds the RESULTS.md table from real receipts, keyed to the IDs in HELDOUT.md. Prints to stdout; never invents a cell.
// Receipts: runs/<date>-heldout-<A|B|best>-<session>-receipt.json with taskId set via ROUTER_TASK_ID.
// Outcomes (pass/fail) come from the Harbor verifier and must be supplied in runs/heldout-outcomes.json: {"<taskId>":{"A":true,"B":false,"best":true}}.
import fs from "node:fs";

const ids = [...fs.readFileSync("HELDOUT.md", "utf8").matchAll(/^\d+\.\s+`([^`]+)`/gm)].map((m) => m[1]);
const arms = ["A", "B", "best"];
const outcomes = fs.existsSync("runs/heldout-outcomes.json") ? JSON.parse(fs.readFileSync("runs/heldout-outcomes.json", "utf8")) : {};
const cells = {};
for (const f of fs.existsSync("runs") ? fs.readdirSync("runs") : []) {
  const m = f.match(/^\d{4}-\d\d-\d\d-heldout-(A|B|best)-.*-receipt\.json$/i);
  if (!m) continue;
  const r = JSON.parse(fs.readFileSync(`runs/${f}`, "utf8"));
  if (!r.final || !ids.includes(r.taskId)) continue; // non-final or unknown-task receipts are never counted
  const arm = m[1].toLowerCase() === "best" ? "best" : m[1].toUpperCase();
  (cells[`${r.taskId}|${arm}`] ??= []).push(r);
}
const fmt = (id, arm) => {
  const r = cells[`${id}|${arm}`];
  if (!r) return "NOT RUN";
  if (r.length > 1) return `AMBIGUOUS (${r.length} receipts)`;
  const x = r[0];
  const pass = outcomes[id]?.[arm];
  const verdict = pass === undefined ? "outcome NOT RECORDED" : pass ? "PASS" : "FAIL";
  return `${verdict}; $${x.actual.cost?.toFixed(4) ?? "unknown"}; ${x.llmCalls} calls; ${x.switches} switches; ${x.failedCalls} failed`;
};
console.log(`| Task | ${arms.join(" | ")} |\n|---|${arms.map(() => "---").join("|")}|`);
for (const id of ids) console.log(`| \`${id}\` | ${arms.map((a) => fmt(id, a)).join(" | ")} |`);
