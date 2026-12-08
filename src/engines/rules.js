import { validateSuggestion } from "./interface.js";

export class RulesEngine {
  name = "rules";
  async decide(input) {
    const s = input.signals ?? {};
    const p = input.policy ?? {};
    const stepUp = [
      s.recentToolFailure === true,
      s.repeatedFileEdits === true,
      s.noProgressTurns >= 2,
      Number.isFinite(s.contextUtilization) && s.contextUtilization >= (p.contextUtilizationStepUp ?? 0.8)
    ].filter(Boolean).length;
    let out;
    if (stepUp >= (p.stepUpSignalsRequired ?? 2)) out = { targetTier: "frontier", reason: `step_up:${stepUp}_independent_signals`, confidence: 0.85 };
    else if ((s.cleanTurns ?? 0) >= (p.cleanTurnsBeforeStepDown ?? 3)) out = { targetTier: "economy", reason: "step_down_after_clean_turns", confidence: 0.75 };
    else out = { targetTier: input.currentTier ?? "standard", reason: "hold_current_tier", confidence: 0.7 };
    return validateSuggestion(out);
  }
}
