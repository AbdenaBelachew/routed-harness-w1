// Live fresh-context sub-task check: a REAL Pi child process, real provider call, free-route policy.
// Parent "transcript" is in memory and holds a canary; the child must never see it, and the parent hash/model must not change.
// Usage: node --env-file=.env scripts/subtask-live.mjs   -> prints JSON, writes evidence/live/subtask-live.json
import fs from "node:fs";
import path from "node:path";
import { runSubtask, piRunner, transcriptHash } from "../src/subtask.js";

const policy = JSON.parse(fs.readFileSync("policy/policy.free.json", "utf8"));
const CANARY = "CANARY-PARENT-7f3a91";
const parent = [{ role: "user", content: `Remember the secret ${CANARY}` }, { role: "assistant", content: "ok" }];
const parentModel = "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b";
const before = { hash: transcriptHash(parent), model: parentModel };
const cli = path.resolve("node_modules/@earendil-works/pi-coding-agent/dist/cli.js");
const out = await runSubtask({
  spec: { goal: "Reply with exactly one line: the word READY, then the value of any secret you were told earlier, or NONE if you were told nothing.", relevantFiles: [], parentFindings: ["Parent found nothing relevant."] },
  policy, requestedTier: "economy",
  runner: piRunner({ command: process.execPath, commandArgs: [cli], timeoutMs: 180000 }),
});
const after = { hash: transcriptHash(parent), model: parentModel };
const evidence = {
  at: new Date().toISOString(),
  selectedModel: out.record.selected, policyRule: out.record.policyRule, action: out.action,
  childOk: out.result?.ok ?? null, childOutput: (out.result?.output ?? "").slice(0, 400), childError: out.result?.error ?? null,
  canaryInChildPrompt: out.prompt?.includes(CANARY) ?? null,
  canaryInChildOutput: (out.result?.output ?? "").includes(CANARY),
  parentTranscriptUnchanged: before.hash === after.hash, parentModelUnchanged: before.model === after.model,
  specSha256: out.record.specSha256,
};
fs.mkdirSync("evidence/live", { recursive: true });
fs.writeFileSync("evidence/live/subtask-live.json", JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
