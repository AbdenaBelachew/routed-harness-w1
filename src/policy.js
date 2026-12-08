import { tierRank } from "./switch-cost.js";

export function pathIsSensitive(text, configuredPaths = []) {
  const normalized = String(text ?? "").replaceAll("\\\\", "/").toLowerCase();
  return configuredPaths.some((p) => normalized.includes(String(p).toLowerCase()));
}

export function applyPolicy({ suggestion, current, models, policy, estimates, taskSpendUsd = 0, taskText = "" }) {
  const eligible = models.filter((m) => m.allowed === true && m.provider && m.id &&
    ["economy", "standard", "frontier"].includes(m.tier) &&
    Number.isFinite(m.pricesUsdPerMillion?.input) &&
    Number.isFinite(m.pricesUsdPerMillion?.cacheRead) &&
    Number.isFinite(m.pricesUsdPerMillion?.cacheWrite));

  const sensitive = pathIsSensitive(taskText, policy.sensitivePaths);
  const floor = sensitive ? policy.sensitiveMinimumTier : "economy";
  const requestedTier = suggestion.targetTier;
  const requiredTier = tierRank(requestedTier) < tierRank(floor) ? floor : requestedTier;

  const candidates = eligible
    .filter((m) => tierRank(m.tier) >= tierRank(requiredTier))
    .sort((a, b) => tierRank(a.tier) - tierRank(b.tier) ||
      a.pricesUsdPerMillion.input - b.pricesUsdPerMillion.input);

  if (!candidates.length) {
    return { action: "stay", model: current, rule: sensitive ? "floor_unavailable" : "no_eligible_candidate", sensitive };
  }

  const candidate = candidates[0];
  if (candidate.provider === current?.provider && candidate.id === current?.id) {
    return { action: "stay", model: current, rule: "already_on_candidate", sensitive };
  }
  if (taskSpendUsd >= policy.taskCostCeilingUsd) {
    return { action: "stay", model: current, rule: "task_cost_ceiling_reached", sensitive };
  }

  const stay = estimates?.stay?.totalUsd;
  const switching = estimates?.switch?.totalUsd;
  const forcedStepUp = sensitive && tierRank(candidate.tier) >= tierRank(floor) &&
    tierRank(current?.tier ?? "economy") < tierRank(floor);

  if (!forcedStepUp && (stay == null || switching == null || switching > stay)) {
    return { action: "stay", model: current, rule: "switch_first_call_cost_exceeds_stay", sensitive, candidate };
  }

  return { action: "switch", model: candidate, rule: forcedStepUp ? "sensitive_path_floor" : "engine_advice_and_economics", sensitive };
}
