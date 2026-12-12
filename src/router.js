import { applyPolicy } from "./policy.js";
import { estimateNextCall } from "./switch-cost.js";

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
export async function routeDecision({ engine, policy, currentModel, signals, prefixTokens, taskText, observedPaths, taskSpendUsd, lastCallAt, compactedSinceLastCall, pinned, now = Date.now(), signal }) {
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
  const decision = applyPolicy({ suggestion, current, models, policy, estimate, taskSpendUsd, taskText, observedPaths, pinned });
  const record = {
    timestamp: new Date(now).toISOString(), policyVersion: policy.version,
    engine: suggestion.engine ?? engine.name ?? "unknown",
    engineInput: { currentTier: current.tier, signals, prefixTokens },
    engineOutput: { targetTier: suggestion.targetTier, reason: suggestion.reason, confidence: suggestion.confidence, fallbackReason: suggestion.fallbackReason ?? null },
    recommendedTier: suggestion.targetTier, requiredTier: decision.requiredTier,
    policyRule: decision.rule, action: decision.action, sensitive: decision.sensitive, sensitiveFloor: decision.floor,
    blockedReason: decision.reason ?? null,
    from: modelKey(currentModel), recommended: decision.candidate ? modelKey(decision.candidate) : modelKey(decision.model), selected: modelKey(decision.model),
    estimates: decision.estimates ?? null, switchOutcome: null,
    actualUsage: null, actualModel: null, actualCostUsd: null, taskOutcome: null
  };
  return { decision, record };
}
