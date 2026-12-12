const tiers = ["economy", "standard", "frontier"];
export const tierRank = (tier) => tiers.indexOf(tier);

const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);

/** Price table for a model at a given prefix size (applies catalog tiers, e.g. inputTokensAbove). */
export function ratesFor(model, prefixTokens = 0) {
  const base = model?.pricesUsdPerMillion ?? {};
  const tier = (base.tiers ?? []).filter((t) => prefixTokens > t.inputTokensAbove).sort((a, b) => b.inputTokensAbove - a.inputTokensAbove)[0];
  const r = { ...base, ...(tier ?? {}) };
  return { input: num(r.input), output: num(r.output), cacheRead: num(r.cacheRead), cacheWrite: num(r.cacheWrite), tierApplied: tier?.inputTokensAbove ?? null };
}

const usd = (tokens, perMillion) => (Number.isFinite(tokens) && perMillion !== null ? (tokens / 1e6) * perMillion : null);
const sum = (...xs) => (xs.some((x) => x === null) ? null : xs.reduce((a, b) => a + b, 0));

/**
 * Price the next call's prefix on `model`.
 *  - cache.supported=false            -> everything at the uncached input rate
 *  - warm                             -> prefix at cacheRead
 *  - cold, cache.writeSurcharge=true  -> prefix at cacheWrite (Anthropic)
 *  - cold, writeSurcharge=false       -> prefix at plain input (OpenAI: the catalog's cacheWrite=0 means "no surcharge", NOT "free")
 */
export function priceCall({ model, prefixTokens, warm, expectedOutputTokens }) {
  const r = ratesFor(model, prefixTokens);
  const cache = model?.cache ?? {};
  let inputRate, mode;
  if (cache.supported === false) { inputRate = r.input; mode = "uncached"; }
  else if (warm) { inputRate = r.cacheRead; mode = "cache_read"; }
  else if (cache.writeSurcharge === true) { inputRate = r.cacheWrite; mode = "cache_write"; }
  else { inputRate = r.input; mode = "uncached_no_write_premium"; }
  const inputUsd = usd(prefixTokens, inputRate);
  const outputUsd = usd(expectedOutputTokens, r.output);
  return { mode, inputRatePerMillion: inputRate, inputUsd, outputUsd, totalUsd: sum(inputUsd, outputUsd), tierApplied: r.tierApplied };
}

/** Is `model`'s prefix cache still warm? Unknown lifetime => cold (conservative for staying, recorded as an assumption). */
export function isWarm({ model, lastCallAt, now, defaultWarmMs, compactedSinceLastCall }) {
  if (compactedSinceLastCall || !Number.isFinite(lastCallAt)) return false;
  if (model?.cache?.supported === false) return false;
  const ttl = Number.isFinite(model?.cache?.warmMs) ? model.cache.warmMs : defaultWarmMs;
  return Number.isFinite(ttl) && now - lastCallAt <= ttl;
}

/**
 * Stay-vs-switch estimate. A switch to a different model ALWAYS starts cold on the candidate
 * (caches are per provider/model). All figures are estimates; `assumptions` lists what they rely on.
 */
export function estimateNextCall({ prefixTokens, current, candidate, lastCallAt, now = Date.now(), defaultWarmMs, cacheWarmMs, expectedOutputTokens = 0, compactedSinceLastCall = false }) {
  const defMs = defaultWarmMs ?? cacheWarmMs;
  const sameModel = current?.provider === candidate?.provider && current?.id === candidate?.id;
  const stayWarm = isWarm({ model: current, lastCallAt, now, defaultWarmMs: defMs, compactedSinceLastCall });
  const stay = priceCall({ model: current, prefixTokens, warm: stayWarm, expectedOutputTokens });
  const sw = sameModel ? stay : priceCall({ model: candidate, prefixTokens, warm: false, expectedOutputTokens });
  const assumptions = [
    "estimate only: output tokens are an assumed expectation, not known before the call",
    "a model switch starts with a cold cache on the target model",
    compactedSinceLastCall ? "compaction since last call: prefix changed, cache treated as cold" : null,
    !Number.isFinite(current?.cache?.warmMs) ? "current model cache lifetime unknown: policy default used" : null
  ].filter(Boolean);
  // Break-even: extra cost of the first call after switching, divided by the per-call saving once both caches are warm.
  const stayWarmCall = priceCall({ model: current, prefixTokens, warm: true, expectedOutputTokens });
  const swWarmCall = priceCall({ model: candidate, prefixTokens, warm: true, expectedOutputTokens });
  const firstCallPenalty = sum(sw.totalUsd, stay.totalUsd === null ? null : -stay.totalUsd);
  const steadySaving = sum(stayWarmCall.totalUsd, swWarmCall.totalUsd === null ? null : -swWarmCall.totalUsd);
  const breakEvenCalls = sameModel || firstCallPenalty === null || steadySaving === null ? null
    : firstCallPenalty <= 0 ? 0 : steadySaving > 0 ? Math.ceil(firstCallPenalty / steadySaving) + 1 : Infinity;
  return {
    firstCallPenaltyUsd: firstCallPenalty, steadyStateSavingPerCallUsd: steadySaving,
    breakEvenCalls: breakEvenCalls === Infinity ? "never" : breakEvenCalls,
    prefixTokens, expectedOutputTokens,
    cacheWarm: stayWarm,
    cacheAgeMs: Number.isFinite(lastCallAt) ? Math.max(0, now - lastCallAt) : null,
    stay, switch: sw,
    crossProvider: current?.provider !== candidate?.provider,
    currency: "USD", assumptions
  };
}
