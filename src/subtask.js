import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { buildSubtaskSpec } from "./subtask-spec.js";
import { pickCandidate, TIERS } from "./policy.js";
import { tierRank, priceCall } from "./switch-cost.js";
import { pathIsSensitive, textMentionsSensitivePath } from "./paths.js";
import { modelKey } from "./router.js";

/**
 * Routing level 2: a fresh-context sub-task.
 *
 * The child sees ONLY the rendered spec (goal, files, constraints, parent findings, acceptance tests).
 * runSubtask() never receives the parent transcript, so it cannot leak it, and it never writes to it.
 * A fresh context has no warm cache to lose, so there is no switch penalty: the child's whole prefix is
 * priced cold on the chosen model. The sensitive-path floor still applies (fail closed).
 */

export function renderSubtaskPrompt(spec) {
  const list = (xs) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (none)");
  return [
    "You are working on a self-contained sub-task. You have no other context than what is written here.",
    `## Goal\n${spec.goal}`,
    `## Relevant files\n${list(spec.relevantFiles)}`,
    `## Constraints\n${list(spec.constraints)}`,
    `## Findings from the parent task\n${list(spec.parentFindings)}`,
    `## Acceptance tests\n${list(spec.acceptanceTests)}`
  ].join("\n\n");
}

/** Stable fingerprint, used to prove the parent transcript was not modified by a sub-task. */
export const transcriptHash = (messages) => createHash("sha256").update(JSON.stringify(messages ?? [])).digest("hex");

/** Pure model choice for a sub-task. Returns { action: "run" | "blocked", ... }. */
export function chooseSubtaskModel({ spec, policy, requestedTier = "economy", expectedOutputTokens = policy.expectedOutputTokens ?? 0 }) {
  if (!TIERS.includes(requestedTier)) throw new Error(`unknown tier ${requestedTier}`);
  const sensitive = spec.relevantFiles.some((p) => pathIsSensitive(p, policy.sensitivePaths)) ||
    textMentionsSensitivePath(`${spec.goal}\n${spec.acceptanceTests.join("\n")}`, policy.sensitivePaths);
  const floor = sensitive ? policy.sensitiveMinimumTier : "economy";
  const requiredTier = TIERS[Math.max(tierRank(requestedTier), tierRank(floor))];
  const model = pickCandidate(policy.models ?? [], requiredTier);
  const base = { sensitive, floor, requiredTier };
  if (!model) return { action: "blocked", rule: "floor_unavailable", reason: `no eligible ${requiredTier}+ model for this sub-task`, ...base };
  const prefixTokens = Math.ceil(renderSubtaskPrompt(spec).length / 4); // rough estimate: ~4 chars per token
  const estimate = priceCall({ model, prefixTokens, warm: false, expectedOutputTokens });
  return { action: "run", model, rule: sensitive ? "sensitive_path_floor" : "subtask_requested_tier", estimate: { ...estimate, prefixTokens, note: "ESTIMATE; fresh context, cache cold by construction" }, ...base };
}

/** Default runner: a separate one-shot Pi process (its own session, no parent history). */
export function piRunner({ extensionPath, command = "pi", commandArgs = [], cwd, env = process.env, timeoutMs = 600000 } = {}) {
  return ({ model, prompt }) => new Promise((resolve) => {
    const args = [...commandArgs, "-p", "--no-session", "--model", modelKey(model)];
    if (extensionPath) args.push("-e", extensionPath);
    args.push(prompt);
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], shell: false });
    let out = "", err = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, output: "", error: String(e.message) }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, output: out, error: code === 0 ? null : err.slice(0, 500) }); });
  });
}

/**
 * Route and run one sub-task. `runner({ model, prompt, spec })` is injected so tests need no Pi or network.
 * Returns the child's output as DATA for the parent to use; nothing is appended to any transcript here.
 */
export async function runSubtask({ spec: input, policy, runner, requestedTier = "economy", onRecord }) {
  const spec = buildSubtaskSpec({ goal: input.goal, relevantFiles: input.relevantFiles, constraints: input.constraints, findings: input.parentFindings ?? input.findings, acceptanceTests: input.acceptanceTests });
  const choice = chooseSubtaskModel({ spec, policy, requestedTier });
  const record = { timestamp: new Date().toISOString(), event: "subtask", policyVersion: policy.version, requestedTier, requiredTier: choice.requiredTier, sensitive: choice.sensitive, action: choice.action, policyRule: choice.rule, selected: choice.model ? modelKey(choice.model) : null, estimate: choice.estimate ?? null, contextBoundary: spec.contextBoundary, specSha256: createHash("sha256").update(JSON.stringify(spec)).digest("hex") };
  if (choice.action === "blocked") { record.blockedReason = choice.reason; onRecord?.(record); return { ...choice, spec, record, result: null }; }
  const prompt = renderSubtaskPrompt(spec);
  const result = await runner({ model: choice.model, prompt, spec });
  record.ok = Boolean(result?.ok);
  onRecord?.(record);
  return { ...choice, spec, prompt, record, result };
}
