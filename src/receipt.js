import { ratesFor } from "./switch-cost.js";

const add = (a, b) => (Number.isFinite(b) ? (a ?? 0) + b : a);

/** Aggregate per-call records into a receipt. Actual figures come from provider usage; estimates are labelled. */
export function buildReceipt({ calls, switches, policy, wallClockMs, now = new Date() }) {
  const byModel = {};
  const tot = { input: null, output: null, cacheRead: null, cacheWrite: null, cost: null };
  let missing = 0;
  const failedCalls = calls.filter((c) => c.failed).length;
  for (const c of calls.filter((x) => !x.failed)) {
    const m = (byModel[c.model] ??= { calls: 0, input: null, output: null, cacheRead: null, cacheWrite: null, cost: null });
    m.calls++;
    if (!c.usage) { missing++; continue; }
    for (const k of ["input", "output", "cacheRead", "cacheWrite", "cost"]) { m[k] = add(m[k], c.usage[k]); tot[k] = add(tot[k], c.usage[k]); }
  }
  const denom = (tot.input ?? 0) + (tot.cacheRead ?? 0) + (tot.cacheWrite ?? 0);
  const pinned = (policy.models ?? []).find((m) => `${m.provider}/${m.id}` === policy.pinnedDefaultModel);
  // Counterfactual: same token counts priced at the pinned default's rates, assuming the same cache split (estimate).
  let pinnedEstimate = null;
  if (pinned && calls.length - failedCalls > 0 && missing === 0 && tot.input !== null) {
    const r = ratesFor(pinned, 0);
    pinnedEstimate = ((tot.input ?? 0) * r.input + (tot.cacheRead ?? 0) * r.cacheRead + (tot.cacheWrite ?? 0) * (r.cacheWrite || r.input) + (tot.output ?? 0) * r.output) / 1e6;
  }
  return {
    createdAt: now.toISOString(), policyVersion: policy.version,
    llmCalls: calls.length - failedCalls, failedCalls, callsMissingUsage: missing, switches, modelUsage: byModel,
    actual: { ...tot, uncachedInputTokens: tot.input, cachedInputTokens: tot.cacheRead, cacheHitRate: denom > 0 ? (tot.cacheRead ?? 0) / denom : null },
    estimate: {
      pinnedDefaultModel: policy.pinnedDefaultModel, pinnedDefaultCostUsd: pinnedEstimate,
      deltaUsd: pinnedEstimate !== null && tot.cost !== null ? tot.cost - pinnedEstimate : null,
      label: "ESTIMATE: actual token counts re-priced at the pinned model's catalog rates; assumes the same cache behaviour"
    },
    wallClockMs, unknown: missing ? `${missing} call(s) had no provider usage; totals exclude them` : null
  };
}
