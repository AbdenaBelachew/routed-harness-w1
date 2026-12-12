import { applyPolicy } from "./policy.js";
import { estimateNextCall } from "./switch-cost.js";
import { randomUUID } from "node:crypto";

const tierRankOf = (t) => ["economy", "standard", "frontier"].indexOf(t);
export const modelKey = (m) => {
  if (!m) return "none";
  return m.id?.startsWith(`${m.provider}/`) ? m.id : `${m.provider}/${m.id}`;
};

export function findConfig(policy, model) {
  return (policy.models ?? []).find((m) => m.provider === model?.provider && m.id === model?.id);
}

/**
 * One routing decision. Engine advice -> policy (single candidate, priced once) -> record.
 * Pure: no Pi, no I/O. Never throws on engine failure (engine is wrapped by FallbackEngine).
 */
export async function routeDecision({ engine, policy, currentModel, signals, prefixTokens, taskText, observedPaths, taskSpendUsd, lastCallAt, compactedSinceLastCall, pinned, observedLatencyMs = {}, now = Date.now(), signal }) {
  const models = policy.models ?? [];
  const current = findConfig(policy, currentModel) ?? { provider: currentModel?.provider, id: currentModel?.id, tier: "standard", unconfigured: true, pricesUsdPerMillion: {}, cache: { supported: false } };
  const suggestion = await engine.decide({
    currentTier: current.tier, signals, policy, signal,
    eligibleTiers: [...new Set(models.filter((m) => m.allowed).map((m) => m.tier))]
  });
  const estimate = (candidate) => estimateNextCall({
    prefixTokens, current, candidate, lastCallAt, now, defaultWarmMs: policy.cacheWarmDefaultMs,
    expectedOutputTokens: policy.expectedOutputTokens ?? 0, compactedSinceLastCall
  });
  const decision = applyPolicy({ suggestion, current, models, policy, estimate, taskSpendUsd, taskText, observedPaths, pinned, observedLatencyMs });
  const est = decision.estimates ?? null;
  const record = {
    schemaVersion: 1, decisionId: randomUUID(), routingLevel: "call",
    timestamp: new Date(now).toISOString(), policyVersion: policy.version,
    policy: { version: policy.version, rule: decision.rule, requestedTier: suggestion.targetTier, finalTier: decision.requiredTier, floor: decision.sensitive ? decision.floor : null, stepDownAllowed: decision.stepDownRejected == null && tierRankOf(suggestion.targetTier) < tierRankOf(current.tier), stepDownRejected: decision.stepDownRejected ?? null },
    switchEconomics: est ? { prefixTokens: est.prefixTokens, cacheState: est.cacheWarm ? "warm" : "cold", cacheAgeMs: est.cacheAgeMs, stayEstimateUsd: est.stay?.totalUsd ?? null, switchEstimateUsd: est.switch?.totalUsd ?? null, firstCallPenaltyUsd: est.firstCallPenaltyUsd, steadyStateSavingPerCallUsd: est.steadyStateSavingPerCallUsd, breakEvenCalls: est.breakEvenCalls } : null,
    engine: suggestion.engine ?? engine.name ?? "unknown",
    engineInput: { currentTier: current.tier, signals, prefixTokens },
    engineOutput: { targetTier: suggestion.targetTier, reason: suggestion.reason, confidence: suggestion.confidence, fallbackReason: suggestion.fallbackReason ?? null },
    recommendedTier: suggestion.targetTier, requiredTier: decision.requiredTier,
    policyRule: decision.rule, action: decision.action, sensitive: decision.sensitive, sensitiveFloor: decision.floor,
    blockedReason: decision.reason ?? null, latency: decision.latency ?? null, observedLatencyMs,
    from: modelKey(currentModel), recommended: decision.candidate ? modelKey(decision.candidate) : modelKey(decision.model), selected: modelKey(decision.model),
    estimates: decision.estimates ?? null, switchOutcome: null,
    actualUsage: null, actualModel: null, actualCostUsd: null, taskOutcome: null
  };
  return { decision, record };
}
