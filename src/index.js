import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RulesEngine } from "./engines/rules.js";
import { LlmEngine } from "./engines/llm.js";
import { applyPolicy } from "./policy.js";
import { estimateNextCall, tierRank } from "./switch-cost.js";
import { appendJsonl, extractUsage } from "./trace.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const policyPath = path.join(repoRoot, "policy", "policy.json");

function readPolicy() {
  return JSON.parse(fs.readFileSync(policyPath, "utf8"));
}
function modelKey(m) { return m ? `${m.provider}/${m.id}` : "none"; }
function tierFor(model, models) {
  return models.find((m) => m.provider === model?.provider && m.id === model?.id)?.tier ?? "standard";
}
function latestUserText(ctx) {
  const entries = ctx.sessionManager.getEntries?.() ?? [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    const msg = e.message ?? e;
    if (msg?.role === "user") {
      const content = msg.content;
      return Array.isArray(content) ? content.filter((p) => p.type === "text").map((p) => p.text).join("\\n") : String(content ?? "");
    }
  }
  return "";
}

export default function routedHarness(pi) {
  const policy = readPolicy();
  const engine = process.env.ROUTER_ENGINE === "llm"
    ? new LlmEngine({
        endpoint: process.env.ROUTER_LLM_ENDPOINT,
        apiKey: process.env.ROUTER_LLM_API_KEY,
        model: process.env.ROUTER_LLM_MODEL,
        requestsPerMinute: process.env.ROUTER_LLM_RPM
      })
    : new RulesEngine();

  const state = {
    enabled: true,
    pinned: null,
    lastCallAt: null,
    lastDecision: null,
    pendingDecision: null,
    recentToolFailure: false,
    repeatedFiles: new Map(),
    noProgressTurns: 0,
    cleanTurns: 0,
    taskSpendUsd: 0,
    taskStartedAt: Date.now(),
    calls: 0,
    switches: 0,
    usageTotals: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reportedCost: 0 }
  };

  const traceFile = () => path.join(repoRoot, "traces", `${new Date().toISOString().slice(0,10)}-best.jsonl`);
  const receiptFile = () => path.join(repoRoot, "runs", `${new Date().toISOString().slice(0,10)}-receipt.json`);

  pi.on("session_start", async (_event, ctx) => {
    ctx.ui.notify("Routed Harness loaded (policy v" + policy.version + ")", "info");
  });

  pi.registerCommand("route", {
    description: "Show or control Routed Harness model routing",
    handler: async (args, ctx) => {
      const parts = String(args ?? "").trim().split(/\\s+/).filter(Boolean);
      const action = parts[0] ?? "status";
      if (action === "off") {
        state.enabled = false;
        state.pinned = modelKey(ctx.model);
        ctx.ui.notify(`Routing disabled; pinned to ${state.pinned}`, "warning");
        return;
      }
      if (action === "on") {
        state.enabled = true;
        state.pinned = null;
        ctx.ui.notify("Automatic routing enabled", "success");
        return;
      }
      if (action === "pin") {
        const key = parts[1];
        const model = policy.models.find((m) => `${m.provider}/${m.id}` === key);
        if (!model) {
          ctx.ui.notify(`Model ${key ?? ""} is not in policy allow-list`, "error");
          return;
        }
        const runtimeModel = ctx.modelRegistry.find(model.provider, model.id);
        if (!runtimeModel) {
          ctx.ui.notify(`Pi cannot find ${key} in its model registry`, "error");
          return;
        }
        const ok = await pi.setModel(runtimeModel);
        if (!ok) {
          ctx.ui.notify(`Pi authentication is not configured for ${key}`, "error");
          return;
        }
        state.enabled = false;
        state.pinned = key;
        ctx.ui.notify(`Routing disabled; pinned to ${key}`, "success");
        return;
      }
      const d = state.lastDecision;
      ctx.ui.notify(
        `Routing: ${state.enabled ? "ON" : "OFF"} | model: ${modelKey(ctx.model)} | engine: ${policy.engine} | last: ${d ? `${d.action} (${d.rule})` : "no decision yet"} | switches: ${state.switches}`,
        "info"
      );
    }
  });

  pi.on("tool_execution_end", (event) => {
    if (event.isError) {
      state.recentToolFailure = true;
      state.cleanTurns = 0;
    }
    const input = event.args ?? {};
    const file = input.path ?? input.file_path ?? input.filePath;
    if (file && ["edit", "write"].includes(event.toolName)) {
      const n = (state.repeatedFiles.get(file) ?? 0) + 1;
      state.repeatedFiles.set(file, n);
    }
  });

  pi.on("session_compact", () => {
    // Compaction changes the prefix. Treat the provider cache as cold.
    state.lastCallAt = null;
  });

  pi.on("turn_start", async (_event, ctx) => {
    if (!state.enabled || state.pinned) return;
    const models = policy.models ?? [];
    if (!ctx.model || models.length < 2) return;

    const contextUsage = ctx.getContextUsage?.();
    const prefixTokens = contextUsage?.tokens ?? 0;
    const repeatedFileEdits = [...state.repeatedFiles.values()].some((n) => n >= 2);
    const signals = {
      recentToolFailure: state.recentToolFailure,
      repeatedFileEdits,
      noProgressTurns: state.noProgressTurns,
      cleanTurns: state.cleanTurns
    };
    const currentConfig = models.find((m) => m.provider === ctx.model.provider && m.id === ctx.model.id);
    const current = currentConfig ?? {
      provider: ctx.model.provider, id: ctx.model.id, tier: "standard",
      pricesUsdPerMillion: { input: null, cacheRead: null, cacheWrite: null }
    };
    const suggestion = await engine.decide({
      currentTier: current.tier,
      signals,
      eligibleTiers: [...new Set(models.filter((m) => m.allowed).map((m) => m.tier))],
      policy,
      signal: ctx.signal
    });
    const taskText = latestUserText(ctx);
    const sensitive = (policy.sensitivePaths ?? []).some((p) => taskText.toLowerCase().includes(String(p).toLowerCase()));
    const requiredTier = sensitive ? policy.sensitiveMinimumTier : suggestion.targetTier;
    const candidate = models
      .filter((m) => m.allowed && tierRank(m.tier) >= tierRank(requiredTier))
      .sort((a, b) => tierRank(a.tier) - tierRank(b.tier) ||
        a.pricesUsdPerMillion.input - b.pricesUsdPerMillion.input)[0];
    if (!candidate) return;

    const estimates = estimateNextCall({
      prefixTokens,
      current,
      candidate,
      lastCallAt: state.lastCallAt,
      cacheWarmMs: policy.cacheWarmDefaultMs
    });
    const decision = applyPolicy({
      suggestion, current, models, policy, estimates,
      taskSpendUsd: state.taskSpendUsd,
      taskText
    });
    const record = {
      timestamp: new Date().toISOString(),
      policyVersion: policy.version,
      engine: policy.engine,
      engineInput: { currentTier: current.tier, signals, prefixTokens },
      engineOutput: suggestion,
      action: decision.action,
      rule: decision.rule,
      from: modelKey(ctx.model),
      to: modelKey(decision.model),
      estimates,
      actualUsage: null,
      taskOutcome: null
    };
    state.lastDecision = record;
    state.pendingDecision = record;

    if (decision.action === "switch" && decision.model) {
      const runtimeModel = ctx.modelRegistry.find(decision.model.provider, decision.model.id);
      if (runtimeModel) {
        const changed = await pi.setModel(runtimeModel);
        if (changed) {
          state.switches += 1;
          state.pendingDecision.to = modelKey(decision.model);
        } else {
          state.pendingDecision.action = "stay";
          state.pendingDecision.rule = "pi_set_model_failed";
        }
      } else {
        state.pendingDecision.action = "stay";
        state.pendingDecision.rule = "candidate_missing_from_pi_registry";
      }
    }
  });

  pi.on("message_end", (event) => {
    if (event.message?.role !== "assistant" || !state.pendingDecision) return;
    const usage = extractUsage(event.message);
    state.pendingDecision.actualUsage = usage;
    state.pendingDecision.actualModel = event.message.model ?? null;
    appendJsonl(traceFile(), state.pendingDecision);
    state.pendingDecision = null;
    state.lastCallAt = Date.now();
    state.calls += 1;
    if (usage) {
      for (const key of ["input", "output", "cacheRead", "cacheWrite"]) {
        if (Number.isFinite(usage[key])) state.usageTotals[key] += usage[key];
      }
      if (Number.isFinite(usage.cost)) {
        state.usageTotals.reportedCost += usage.cost;
        state.taskSpendUsd += usage.cost;
      }
    }
    state.recentToolFailure = false;
  });

  pi.on("turn_end", (event) => {
    if (event.toolResults?.some((r) => r.isError)) {
      state.cleanTurns = 0;
      state.noProgressTurns += 1;
    } else {
      state.cleanTurns += 1;
      state.noProgressTurns = 0;
    }
  });

  pi.on("agent_settled", () => {
    const totalInput = state.usageTotals.input;
    const totalCacheRead = state.usageTotals.cacheRead;
    const receipt = {
      createdAt: new Date().toISOString(),
      policyVersion: policy.version,
      modelMix: "See traces for per-call model selections",
      calls: state.calls,
      switches: state.switches,
      reportedUsage: state.usageTotals,
      cacheHitRate: totalInput + totalCacheRead > 0 ? totalCacheRead / (totalInput + totalCacheRead) : null,
      estimatedPinnedFrontierCostUsd: null,
      wallClockMs: Date.now() - state.taskStartedAt,
      note: "Pinned-frontier estimate is intentionally null until provider price and usage accounting are validated."
    };
    fs.mkdirSync(path.dirname(receiptFile()), { recursive: true });
    fs.writeFileSync(receiptFile(), JSON.stringify(receipt, null, 2));
  });
}
