/**
 * Shared decision-engine contract.
 * Engines return advice only; policy.js is the final authority.
 */
export function validateSuggestion(value) {
  if (!value || typeof value !== "object") throw new Error("Engine returned no suggestion");
  if (typeof value.reason !== "string") throw new Error("Suggestion.reason must be a string");
  if (!["economy", "standard", "frontier"].includes(value.targetTier)) {
    throw new Error("Suggestion.targetTier must be economy, standard, or frontier");
  }
  const confidence = Number(value.confidence);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new Error("Suggestion.confidence must be between 0 and 1");
  }
  return { targetTier: value.targetTier, reason: value.reason, confidence };
}
