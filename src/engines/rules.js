import { validateSuggestion } from "./interface.js";

export class RulesEngine {
  async decide(input) {
    const signals = input.signals ?? {};
    const stepUpCount = [
      signals.recentToolFailure === true,
      signals.repeatedFileEdits === true,
      signals.noProgressTurns >= 2
    ].filter(Boolean).length;

    let suggestion;
    if (stepUpCount >= (input.policy.stepUpSignalsRequired ?? 2)) {
      suggestion = {
        targetTier: "frontier",
        reason: `step_up:${stepUpCount}_independent_run_signals`,
        confidence: 0.85
      };
    } else if ((signals.cleanTurns ?? 0) >= (input.policy.cleanTurnsBeforeStepDown ?? 3)) {
      suggestion = {
        targetTier: "economy",
        reason: "step_down_after_clean_turns",
        confidence: 0.75
      };
    } else {
      suggestion = {
        targetTier: input.currentTier ?? "standard",
        reason: "hold_current_tier",
        confidence: 0.7
      };
    }
    return validateSuggestion(suggestion);
  }
}
