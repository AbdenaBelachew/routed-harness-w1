import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { RulesEngine } from "./engines/rules.js";
import { LlmEngine } from "./engines/llm.js";
import { FallbackEngine } from "./engines/fallback.js";
import { routeDecision, modelKey, findConfig } from "./router.js";
import { tierRank } from "./switch-cost.js";
import { pathIsSensitive, textMentionsSensitivePath } from "./paths.js";
import { appendJsonl, extractUsage, redact } from "./trace.js";
import { buildReceipt } from "./receipt.js";
import { runSubtask, piRunner } from "./subtask.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const PATH_ARGS = ["path", "file_path", "filePath"];
const TRACE_LABEL = process.env.ROUTER_TRACE_LABEL || "best";
/** Optional external task id (Harbor does not pass one; set via agent env `ROUTER_TASK_ID`). Never invented. */
const TASK_ID = process.env.ROUTER_TASK_ID || null;
const safeName = (s) => String(s ?? "").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64) || "nosession";

export function loadPolicy(file = process.env.ROUTER_POLICY ? path.resolve(repoRoot, process.env.ROUTER_POLICY) : path.join(repoRoot, "policy", "policy.json")) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
export function buildEngine(env = process.env) {
  const rules = new RulesEngine();
  if (env.ROUTER_ENGINE !== "llm") return rules;
  return new FallbackEngine(new LlmEngine({
    endpoint: env.ROUTER_LLM_ENDPOINT, apiKey: env.ROUTER_LLM_API_KEY, model: env.ROUTER_LLM_MODEL,
    requestsPerMinute: env.ROUTER_LLM_RPM
  }), rules);
}

function latestUserText(ctx) {
  const entries = ctx.sessionManager?.getEntries?.() ?? [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const msg = entries[i].message ?? entries[i];
    if (msg?.role === "user") {
      const c = msg.content;
      return Array.isArray(c) ? c.filter((p) => p.type === "text").map((p) => p.text).join("\n") : String(c ?? "");
    }
  }
  return "";
}
// A shell command that writes/moves/deletes (redirect, tee, sed -i, mv, cp, rm, touch, mkdir, patch, git apply/checkout/restore ...).
const MUTATING_SHELL = /(^|[\s;&|(])(tee|mv|cp|rm|touch|mkdir|rmdir|ln|truncate|install|patch|dd|chmod|chown)\b|\bsed\s+(-[a-z]*i|--in-place)|\bgit\s+(apply|checkout|restore|mv|rm)\b|(^|[^>0-9&])>>?\s*[^\s&]|\b(python3?|node|perl|ruby)\s+(-c|-e)\b/i;
export function bashMutatesSensitivePath(command, sensitivePaths) {
  return typeof command === "string" && MUTATING_SHELL.test(command) && textMentionsSensitivePath(command, sensitivePaths);
}
function pathsFromArgs(args) {
  const out = [];
  for (const k of PATH_ARGS) if (typeof args?.[k] === "string") out.push(args[k]);
  if (typeof args?.command === "string") out.push(...args.command.split(/[\s"'`=:,;()<>|]+/).filter((t) => t.includes("/") || t.includes("\\")));
  return out;
}

export default function routedHarness(pi, opts = {}) {
  const policy = opts.policy ?? loadPolicy();
  const engine = opts.engine ?? buildEngine();
  const outDir = opts.outDir ?? process.env.ROUTER_TRACE_OUT ?? repoRoot;
  const day = () => new Date().toISOString().slice(0, 10);
  const traceFile = () => path.join(outDir, "traces", `${day()}-${TRACE_LABEL}.jsonl`);
  // One receipt per session: a shared day+label name made concurrent/sequential tasks overwrite each other's receipt.
  const receiptFile = () => path.join(outDir, "runs", `${day()}-${TRACE_LABEL}-${safeName(state.sessionId)}-receipt.json`);

  const state = {
    sessionId: null, enabled: true, pinned: null, lastCallAt: null, compacted: false,
    lastDecision: null, latencyByModel: {}, pending: null, history: [], observedPaths: new Set(),
    recentToolFailure: false, editCounts: new Map(), noProgressTurns: 0, cleanTurns: 0,
    taskSpendUsd: 0, startedAt: Date.now(), calls: [], switches: 0, tracing: true
  };

  const safe = (name, fn) => async (...a) => {
    try { return await fn(...a); } catch (err) {
      // Never crash Pi: record and carry on without switching.
      try { appendJsonl(traceFile(), redact({ timestamp: new Date().toISOString(), event: "router_error", hook: name, error: String(err?.message ?? err).slice(0, 300) })); } catch { /* ignore */ }
    }
  };

  const flush = (rec) => { if (rec) { state.history.push(rec); state.history = state.history.slice(-50); try { appendJsonl(traceFile(), redact({ sessionId: state.sessionId, taskId: TASK_ID, ...rec })); } catch { /* ignore */ } } };

  pi.on("session_start", safe("session_start", async (_e, ctx) => {
    state.sessionId = ctx.sessionManager?.getSessionId?.() ?? randomUUID();
    const issues = [];
    for (const m of policy.models.filter((x) => x.allowed)) {
      const rt = ctx.modelRegistry?.find?.(m.provider, m.id);
      if (!rt) { issues.push(`${modelKey(m)} missing from Pi registry`); continue; }
      if (!m.referencePrices && rt.cost && ["input", "output", "cacheRead", "cacheWrite"].some((k) => rt.cost[k] !== m.pricesUsdPerMillion[k])) issues.push(`${modelKey(m)} price differs from Pi catalog`);
      if (rt.input && !rt.input.includes("text")) issues.push(`${modelKey(m)} lacks text input`);
    }
    // Evidence must not vanish silently: probe the output dir now and say so if it is not writable.
    let outDirWritable = true;
    try { fs.mkdirSync(path.join(outDir, "traces"), { recursive: true }); fs.mkdirSync(path.join(outDir, "runs"), { recursive: true }); fs.accessSync(path.join(outDir, "traces"), fs.constants.W_OK); fs.accessSync(path.join(outDir, "runs"), fs.constants.W_OK); }
    catch (err) { outDirWritable = false; console.error(`[routed-harness] output dir ${outDir} is not writable (${err.code ?? err.message}); traces and receipts will NOT be saved. Set ROUTER_TRACE_OUT to a writable path.`); }
    state.outDirWritable = outDirWritable;
    flush({ timestamp: new Date().toISOString(), event: "router_loaded", policyVersion: policy.version, engine: engine.name, modelConfigIssues: issues, outDir, outDirWritable });
    ctx.ui?.notify?.(`Routed Harness loaded (policy v${policy.version})${issues.length ? ` — ${issues.length} model issue(s): see /route status` : ""}`, issues.length ? "warning" : "info");
    state.modelIssues = issues;
  }));

  pi.on("tool_execution_start", safe("tool_execution_start", (event) => {
    for (const p of pathsFromArgs(event.args)) if (pathIsSensitive(p, policy.sensitivePaths) || /[\\/]/.test(p)) state.observedPaths.add(p);
  }));

  // Fail-closed enforcement point: a mutating tool call on a sensitive path is blocked while the active model is under the floor.
  pi.on("tool_call", safe("tool_call", (event, ctx) => {
    if (!["edit", "write", "bash"].includes(event.toolName)) return;
    const hit = event.toolName === "bash"
      ? bashMutatesSensitivePath(event.input?.command, policy.sensitivePaths)
      : pathsFromArgs(event.input).some((p) => pathIsSensitive(p, policy.sensitivePaths));
    if (!hit) return;
    const cur = findConfig(policy, ctx.model);
    if (tierRank(cur?.tier ?? "standard") >= tierRank(policy.sensitiveMinimumTier)) return;
    flush({ timestamp: new Date().toISOString(), event: "tool_blocked", policyRule: "sensitive_path_floor", from: modelKey(ctx.model), tool: event.toolName });
    return { block: true, reason: `Sensitive path requires a ${policy.sensitiveMinimumTier}-tier model; routing will step up before the next turn.` };
  }));

  pi.on("tool_execution_end", safe("tool_execution_end", (event) => {
    if (event.isError) { state.recentToolFailure = true; state.cleanTurns = 0; }
    if (["edit", "write"].includes(event.toolName)) for (const p of pathsFromArgs(event.args)) state.editCounts.set(p, (state.editCounts.get(p) ?? 0) + 1);
  }));

  pi.on("session_compact", safe("session_compact", () => { state.compacted = true; }));

  /** Credentials as Pi's own runtime sees them (not process.env): null when Pi cannot tell us. */
  const authConfigured = (ctx, rt) => (typeof ctx.modelRegistry?.hasConfiguredAuth === "function" ? Boolean(ctx.modelRegistry.hasConfiguredAuth(rt)) : null);

  /** Models whose provider has no credentials in Pi's runtime are not proposed (never the current model). Reason is traced. */
  function withAvailableModels(ctx) {
    const unavailable = [];
    const models = policy.models.map((m) => {
      if (!m.allowed || modelKey(m) === modelKey(ctx.model)) return m;
      const rt = ctx.modelRegistry?.find?.(m.provider, m.id);
      if (rt && authConfigured(ctx, rt) === false) { unavailable.push(`${modelKey(m)}:no_auth`); return { ...m, allowed: false }; }
      return m;
    });
    return { policy: unavailable.length ? { ...policy, models } : policy, unavailable };
  }

  /** One place that performs a switch and says WHY it failed. Never throws, never logs secret values. */
  async function trySetModel(rt, ctx) {
    const configured = authConfigured(ctx, rt);
    if (configured === false) return { ok: false, outcome: "failed_no_auth", rule: "provider_auth_unavailable", detail: `Pi has no credentials for provider "${rt.provider}" (check the provider's API-key environment variable is set in Pi's process)` };
    try {
      if (await pi.setModel(rt)) return { ok: true };
      return { ok: false, outcome: configured === true ? "failed_set_model_rejected" : "failed_no_auth", rule: "pi_set_model_failed", detail: configured === true ? "Pi reported credentials but rejected the model selection" : "Pi refused the model selection (credentials unknown)" };
    } catch (err) {
      const msg = String(err?.message ?? err).slice(0, 200);
      const auth = /no api key|api key|credential|unauthori|auth/i.test(msg);
      return { ok: false, outcome: auth ? "failed_no_auth" : "failed_set_model_error", rule: "pi_set_model_failed", detail: msg };
    }
  }

  pi.on("turn_start", safe("turn_start", async (_e, ctx) => {
    if (state.pending) { state.pending.switchOutcome ??= "no_assistant_message"; flush(state.pending); state.pending = null; }
    if (!state.enabled || !ctx.model) return;
    const usage = ctx.getContextUsage?.();
    const prefixTokens = Number.isFinite(usage?.tokens) ? usage.tokens : 0;
    const window = ctx.model.contextWindow;
    const signals = {
      recentToolFailure: state.recentToolFailure,
      repeatedFileEdits: [...state.editCounts.values()].some((n) => n >= 2),
      noProgressTurns: state.noProgressTurns, cleanTurns: state.cleanTurns,
      contextUtilization: Number.isFinite(window) && window > 0 ? prefixTokens / window : null
    };
    const avail = withAvailableModels(ctx);
    const { decision, record } = await routeDecision({
      engine, policy: avail.policy, currentModel: ctx.model, signals, prefixTokens, taskText: latestUserText(ctx),
      observedPaths: [...state.observedPaths], taskSpendUsd: state.taskSpendUsd, lastCallAt: state.lastCallAt,
      compactedSinceLastCall: state.compacted, pinned: state.pinned, observedLatencyMs: { ...state.latencyByModel }, signal: ctx.signal
    });
    if (avail.unavailable.length) record.unavailableModels = avail.unavailable;
    state.lastDecision = record; state.pending = record; state.pendingStartedAt = Date.now();
    if (decision.action === "blocked") {
      record.switchOutcome = "blocked_fail_closed";
      ctx.ui?.notify?.(`Routing BLOCKED: ${decision.reason}. Staying on ${modelKey(ctx.model)}; sensitive edits will be refused.`, "error");
      return;
    }
    if (decision.action !== "switch") { record.switchOutcome = "stay"; return; }
    const rt = ctx.modelRegistry?.find?.(decision.model.provider, decision.model.id);
    if (!rt) { record.action = "stay"; record.policyRule = "candidate_missing_from_pi_registry"; record.switchOutcome = "failed_not_in_registry"; return; }
    const r = await trySetModel(rt, ctx);
    if (r.ok) { state.switches += 1; record.switchOutcome = "switched"; state.compacted = false; }
    else { record.action = "stay"; record.policyRule = r.rule; record.switchOutcome = r.outcome; record.switchError = r.detail; }
  }));

  pi.on("message_end", safe("message_end", (event) => {
    const m = event.message;
    if (m?.role !== "assistant") return;
    const usage = extractUsage(m);
    const failed = m.stopReason === "error" || m.stopReason === "aborted";
    const callModel = m.model ? (m.provider && m.model.startsWith(`${m.provider}/`) ? m.model : `${m.provider}/${m.model}`) : `${m.provider ?? "?"}/?`;
    state.calls.push({ model: callModel, usage: failed ? null : usage, failed, stopReason: m.stopReason ?? null });
    state.lastCallAt = Date.now(); state.compacted = false;
    if (usage?.cost != null) state.taskSpendUsd += usage.cost;
    state.recentToolFailure = false;
    if (state.pending) {
      // A switch whose very first call errors must not read as a clean "switched" (observed: Gemini 400 after a cross-provider switch).
      if (failed && state.pending.switchOutcome === "switched") state.pending.switchOutcome = "switched_then_call_failed";
      Object.assign(state.pending, { latencyMs: state.pendingStartedAt ? Date.now() - state.pendingStartedAt : null, stopReason: m.stopReason ?? null, errorMessage: failed ? String(m.errorMessage ?? "").slice(0, 200) : null, actualUsage: failed ? null : usage, actualModel: m.model ?? null, actualCostUsd: failed ? null : usage?.cost ?? null, usageMissing: failed || usage === null });
      // Measured latency of successful calls feeds the policy's enforced latencyTargetMs.
      if (!failed && Number.isFinite(state.pending.latencyMs)) state.latencyByModel[callModel] = state.pending.latencyMs;
      flush(state.pending); state.pending = null;
    }
    try { writeReceipt(false); } catch { /* best effort here; agent_settled retries and reports */ }
  }));

  pi.on("turn_end", safe("turn_end", (event) => {
    if (event.toolResults?.some((r) => r.isError)) { state.cleanTurns = 0; state.noProgressTurns += 1; }
    else { state.cleanTurns += 1; state.noProgressTurns = 0; }
  }));

  // The receipt is (re)written after every completed call, not only at agent_settled: Harbor kills an agent
  // that hits its timeout and agent_settled never fires, which used to leave traces but no receipt.
  function writeReceipt(final) {
    const receipt = { sessionId: state.sessionId, taskId: TASK_ID, final, ...buildReceipt({ calls: state.calls, switches: state.switches, policy, wallClockMs: Date.now() - state.startedAt }) };
    fs.mkdirSync(path.dirname(receiptFile()), { recursive: true });
    fs.writeFileSync(receiptFile(), JSON.stringify(receipt, null, 2));
  }

  pi.on("agent_settled", safe("agent_settled", () => {
    if (state.pending) { state.pending.switchOutcome ??= "no_assistant_message"; flush(state.pending); state.pending = null; }
    writeReceipt(true);
  }));

  const fmt = (d) => d ? `${d.action} (${d.policyRule}) ${d.from} -> ${d.selected}${d.sensitive ? " [sensitive floor " + d.sensitiveFloor + "]" : ""}` : "no decision yet";
  pi.registerCommand("route", {
    description: "Routed Harness: /route [status|on|off|pin <provider/model>|unpin|explain|history|subtask <goal> [-- files]]",
    handler: safe("route_command", async (args, ctx) => {
      const [action = "status", arg] = String(args ?? "").trim().split(/\s+/).filter(Boolean);
      const say = (t, lvl = "info") => ctx.ui?.notify?.(t, lvl);
      if (action === "subtask") {
        // /route subtask <goal words> [-- file1 file2 ...]: fresh-context child. The parent session and its model are not touched.
        const raw = String(args).trim().replace(/^subtask\s*/, "");
        const [goal, files = ""] = raw.split(/\s+--\s+/);
        const spec = { goal, relevantFiles: files.split(/\s+/).filter(Boolean) };
        const out = await runSubtask({ spec, policy, runner: opts.subtaskRunner ?? piRunner({ extensionPath: path.join(repoRoot, "src", "index.js") }), onRecord: (r) => flush({ sessionId: state.sessionId, ...r }) });
        if (out.action === "blocked") return say(`Sub-task BLOCKED: ${out.reason}`, "error");
        return say(`Sub-task on ${out.record.selected} (${out.policyRule}), ok=${out.record.ok}\n${String(out.result?.output ?? out.result?.error ?? "").slice(0, 2000)}`, out.record.ok ? "info" : "error");
      }
      if (action === "off") { state.enabled = false; say(`Routing OFF; staying on ${modelKey(ctx.model)} (no automatic switches)`, "warning"); }
      else if (action === "on") { state.enabled = true; state.pinned = null; say("Automatic routing ON"); }
      else if (action === "unpin") { state.pinned = null; say("Unpinned; routing continues per enabled state"); }
      else if (action === "pin") {
        const cfg = policy.models.find((m) => arg === `${m.provider}/${m.id}` && m.allowed);
        const rt = cfg && ctx.modelRegistry?.find?.(cfg.provider, cfg.id);
        if (!cfg) say(`${arg ?? "(none)"} is not in the policy allow-list`, "error");
        else if (!rt) say(`Pi cannot find ${arg} in its registry`, "error");
        else {
          const r = await trySetModel(rt, ctx);
          if (!r.ok) say(`Cannot pin ${arg}: ${r.outcome} - ${r.detail}`, "error");
          else { state.pinned = arg; say(`Pinned to ${arg}; automatic switching suspended`, "success"); }
        }
      }
      else if (action === "explain") {
        const d = state.lastDecision;
        if (!d) return say("No routing decision yet");
        const e = d.estimates;
        say([fmt(d), `engine: ${d.engine} -> ${d.engineOutput?.targetTier} (${d.engineOutput?.reason}, conf ${d.engineOutput?.confidence})${d.engineOutput?.fallbackReason ? " [fallback: " + d.engineOutput.fallbackReason + "]" : ""}`,
          `policy: required tier ${d.requiredTier}; sensitive=${d.sensitive}${d.blockedReason ? "; BLOCKED: " + d.blockedReason : ""}`,
          e ? `estimate (not actual): stay $${e.stay.totalUsd?.toFixed(4)} vs switch $${e.switch.totalUsd?.toFixed(4)}; cache ${e.cacheWarm ? "warm" : "cold"}; ${e.assumptions.join("; ")}` : "no estimate"].join("\n"));
      }
      else if (action === "history") say(state.history.filter((h) => h.action).slice(-10).map((h, i) => `${i + 1}. ${h.timestamp.slice(11, 19)} ${fmt(h)}`).join("\n") || "No decisions yet");
      else say(`Routing: ${state.enabled ? "ON" : "OFF"}${state.pinned ? ` | pinned ${state.pinned}` : ""} | model: ${modelKey(ctx.model)} | engine: ${engine.name} | policy v${policy.version} | last: ${fmt(state.lastDecision)} | switches: ${state.switches}${state.modelIssues?.length ? " | issues: " + state.modelIssues.join("; ") : ""}`);
    })
  });

  opts.onState?.(state); // test hook only
}
