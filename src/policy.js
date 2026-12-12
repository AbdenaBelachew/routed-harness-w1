import { tierRank } from "./switch-cost.js";
import { pathIsSensitive, textMentionsSensitivePath } from "./paths.js";
export { pathIsSensitive };

export const TIERS = ["economy", "standard", "frontier"];

export function isEligible(m) {
  const p = m?.pricesUsdPerMillion;
  return m?.allowed === true && m.provider && m.id && TIERS.includes(m.tier) &&
    [p?.input, p?.output, p?.cacheRead, p?.cacheWrite].every((v) => Number.isFinite(v) && v >= 0);
}

/** Cheapest eligible model at exactly `tier` or above, preferring the lowest tier then lowest input price. */
export function pickCandidate(models, tier) {
  return models.filter(isEligible).filter((m) => tierRank(m.tier) >= tierRank(tier))
    .sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || a.pricesUsdPerMillion.input - b.pricesUsdPerMillion.input)[0];
}

/**
 * Policy is the final authority. Engine advice only picks a *requested* tier; the policy
 * 1) computes the required floor from sensitivity (observed tool paths and task text can only RAISE it),
 * 2) limits step-down to one tier, 3) selects exactly one candidate, 4) prices that candidate via `estimate(candidate)`,
 * 5) fails closed (action "blocked") when a mandatory floor cannot be met.
 */
export function applyPolicy({ suggestion, current, models, policy, estimate, estimates, taskSpendUsd = 0, taskText = "", observedPaths = [], pinned = null, observedLatencyMs = {} }) {
  const sensitive = observedPaths.some((p) => pathIsSensitive(p, policy.sensitivePaths)) ||
    textMentionsSensitivePath(taskText, policy.sensitivePaths);
  const floor = sensitive ? policy.sensitiveMinimumTier : "economy";
  const curRank = tierRank(current?.tier ?? "standard");
  const reqRank = tierRank(suggestion.targetTier);

  let requestedRank = reqRank;
  let steppedDownLimited = false;
  let stepDownRejected = null;
  // A step-down below the current tier needs enough engine confidence; otherwise policy holds the current tier.
  if (reqRank < curRank && !(suggestion.confidence >= (policy.stepDownMinConfidence ?? 0))) {
    requestedRank = curRank; stepDownRejected = "confidence_below_minimum";
  }
  // one-tier step-down over the tiers that have an eligible model (a 2-tier pool steps frontier -> economy directly)
  const below = TIERS.filter((t) => models.some((m) => isEligible(m) && m.tier === t)).map(tierRank).filter((r) => r < curRank);
  const maxDown = Math.max(1, policy.maxStepDownTiers ?? 1);
  const sortedBelow = [...below].sort((a, b) => b - a);
  const oneStep = sortedBelow.length ? sortedBelow[Math.min(maxDown, sortedBelow.length) - 1] : curRank - 1;
  if (stepDownRejected === null && reqRank < oneStep) { requestedRank = oneStep; steppedDownLimited = true; }
  const requiredRank = Math.max(requestedRank, tierRank(floor));
  const requiredTier = TIERS[requiredRank];
  const base = { sensitive, floor, requiredTier, steppedDownLimited, stepDownRejected };

  if (pinned) return { action: "stay", model: current, rule: "manual_pin", ...base };

  const candidate = pickCandidate(models, requiredTier);
  const currentMeetsFloor = tierRank(current?.tier ?? "standard") >= tierRank(floor);
  if (!candidate) {
    return sensitive && !currentMeetsFloor
      ? { action: "blocked", model: current, rule: "floor_unavailable", reason: `no eligible ${floor}+ model for sensitive work`, ...base }
      : { action: "stay", model: current, rule: "no_eligible_candidate", ...base };
  }

  const est = estimate ? estimate(candidate) : estimates;
  const keyOf = (m) => `${m?.provider}/${m?.id}`;
  const same = candidate.provider === current?.provider && candidate.id === current?.id;
  const forcedFloor = sensitive && tierRank(current?.tier ?? "standard") < tierRank(floor);

  // Latency target: ENFORCED when policy.latencyEnforcement === "enforced" and latencyTargetMs is finite.
  // Input is the session's own measured per-model latency (observedLatencyMs, ms). A model never measured is
  // unknown: neither compliant nor breaching. The mandatory sensitive floor and the cost ceiling outrank latency.
  const target = policy.latencyEnforcement === "enforced" && Number.isFinite(policy.latencyTargetMs) ? policy.latencyTargetMs : null;
  if (target !== null && !forcedFloor && taskSpendUsd < policy.taskCostCeilingUsd) {
    const lat = (m) => observedLatencyMs?.[keyOf(m)];
    const breaches = (m) => Number.isFinite(lat(m)) && lat(m) > target;
    const fast = models.filter(isEligible).filter((m) => tierRank(m.tier) >= requiredRank && Number.isFinite(lat(m)) && lat(m) <= target)
      .sort((a, b) => a.pricesUsdPerMillion.input - b.pricesUsdPerMillion.input)[0];
    const toFast = (rule, latency) => ({ action: "switch", model: fast, candidate: fast, rule, latency: { targetMs: target, ...latency }, estimates: estimate ? estimate(fast) : est, ...base });
    if (same && breaches(current) && fast && keyOf(fast) !== keyOf(current)) return toFast("latency_target_exceeded", { observedMs: lat(current), toMs: lat(fast) });
    if (!same && breaches(candidate)) {
      if (fast && keyOf(fast) !== keyOf(current)) return toFast("latency_compliant_candidate", { rejectedMs: lat(candidate), toMs: lat(fast) });
      return { action: "stay", model: current, candidate, rule: "candidate_latency_exceeds_target", latency: { targetMs: target, observedMs: lat(candidate) }, estimates: est, ...base };
    }
  }
  if (same) return { action: "stay", model: current, rule: "already_on_candidate", estimates: est, ...base };

  const forcedStepUp = sensitive && !currentMeetsFloor;
  const switchCost = est?.switch?.totalUsd ?? est?.switch?.inputUsd ?? null;
  const stayCost = est?.stay?.totalUsd ?? est?.stay?.inputUsd ?? null;

  if (forcedStepUp) {
    // Mandatory: never silently stay under-tier, never let the ceiling downgrade the floor.
    if (taskSpendUsd >= policy.taskCostCeilingUsd || (switchCost != null && taskSpendUsd + switchCost > policy.taskCostCeilingUsd)) {
      return { action: "blocked", model: current, candidate, rule: "floor_exceeds_cost_ceiling", reason: "mandatory sensitive-path model does not fit the task cost ceiling", estimates: est, ...base };
    }
    return { action: "switch", model: candidate, rule: "sensitive_path_floor", estimates: est, ...base };
  }
  if (taskSpendUsd >= policy.taskCostCeilingUsd) return { action: "stay", model: current, rule: "task_cost_ceiling_reached", estimates: est, ...base };
  if (stayCost == null || switchCost == null) return { action: "stay", model: current, rule: "estimate_unavailable", estimates: est, ...base };
  if (switchCost > stayCost) return { action: "stay", model: current, rule: "switch_first_call_cost_exceeds_stay", candidate, estimates: est, ...base };
  return { action: "switch", model: candidate, rule: "engine_advice_and_economics", estimates: est, ...base };
}
