const tiers = ["economy", "standard", "frontier"];

export function tierRank(tier) {
  return tiers.indexOf(tier);
}

function rate(model, key) {
  const value = model?.pricesUsdPerMillion?.[key];
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function costUsd(tokens, usdPerMillion) {
  if (!Number.isFinite(tokens) || usdPerMillion === null) return null;
  return (tokens / 1_000_000) * usdPerMillion;
}

export function estimateNextCall({ prefixTokens, current, candidate, lastCallAt, now = Date.now(), cacheWarmMs }) {
  const warm = Number.isFinite(lastCallAt) && now - lastCallAt <= cacheWarmMs;
  const currentRead = warm ? rate(current, "cacheRead") : rate(current, "input");
  const targetWrite = rate(candidate, "cacheWrite") ?? rate(candidate, "input");

  const stayInputUsd = costUsd(prefixTokens, currentRead);
  const switchInputUsd = costUsd(prefixTokens, targetWrite);
  const stayOutputUsd = 0;
  const switchOutputUsd = 0;

  return {
    prefixTokens,
    cacheWarm: warm,
    cacheAgeMs: Number.isFinite(lastCallAt) ? Math.max(0, now - lastCallAt) : null,
    stay: { inputUsd: stayInputUsd, outputUsd: stayOutputUsd, totalUsd: stayInputUsd },
    switch: { inputUsd: switchInputUsd, outputUsd: switchOutputUsd, totalUsd: switchInputUsd },
    currency: "USD",
    note: "Input-side estimate only; output tokens are unknown before the call."
  };
}
