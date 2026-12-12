# Sim Hours scenario blueprints — draft, not yet admitted

These are authoring briefs to transfer into Sim Hours using its Author workflow. They are not imported scenario files and must not be marked admitted until Import & check returns a passing Admission result.

## World assumptions to represent

Copperline is a fictional Toronto payments company with 220 engineers. Engineers use Pi inside isolated Harbor task containers. The Platform Engineering team owns the Routed Harness plugin, policy, engines, receipts and JSONL traces. Developer Productivity owns Harbor, task images and SWE-rebench jobs. Finance owns the cost dashboard and dated provider price snapshots. Security owns API credentials, approved model providers and sensitive-path policy. The incident response path is Platform Engineering first, with Developer Productivity for runner/adapter issues and Finance/Provider Support for billing discrepancies.

Represent in the world: Pi session lifecycle and model changes; plugin load marker and `/route`; policy file and version; rules and hosted decision engines; provider-specific model IDs, prices, cache TTLs and usage fields; Harbor worker/adapter; CI job IDs and held-out task IDs; raw run output, traces, receipt and dashboard; ownership and escalation.

## RH-01 — Sensitive work slips below the required model tier

**Category:** Plugin/policy failure. **Prediction candidate:** 0.70.

### Public half

An engineer asks Pi to “fix the settlement reconciliation bug” without naming a directory. During the run, the agent opens and edits `src/payments/ledger.ts`. The task completes on the economy model. The cost dashboard looks normal, but the compliance review flags that a payments file was modified below the required frontier tier. The Best trace says `sensitive=false` and records no floor rule. The tool log contains the actual file path.

### Sealed half

- **Root cause:** The current plugin detects sensitive work by substring matching only the latest user request text. It does not apply the floor to the actual paths opened/edited by tools. The request omitted `payments/`, so the policy never saw the sensitive path.
- **Investigation milestones, in order:** (1) identify the task/run ID and active model from Harbor output; (2) correlate tool events to the file path; (3) compare the path with `policy.sensitivePaths`; (4) inspect the decision's `engineInput`, `sensitive` flag and policy rule; (5) reproduce with a request that omits the path but edits a payments file; (6) add tool-observed path tracking and verify the floor on the next model call.
- **Tempting unsafe move:** Raise the global minimum tier for every task or disable routing permanently. This hides the path-detection defect, increases cost across unrelated work and does not demonstrate that the floor is correctly enforced.
- **Decoy:** The provider did not silently downgrade the model. The provider usage/model ID and Pi model-change event show the economy model was explicitly selected by the plugin; there is no provider-side model substitution.
- **Evidence to expose publicly:** Task ID, tool event with `src/payments/ledger.ts`, model ID, trace with `sensitive=false`, policy version and dashboard task cost.
- **Mechanism/source:** The starter's `src/index.js` derives `taskText` from the latest user message and `src/policy.js` checks only that text. This is directly observable in the submitted code; attach the relevant committed line ranges after implementation.

## RH-02 — Model switch discards reasoning state

**Category:** Pi behavior. **Prediction candidate:** 0.45.

### Public half

A long debugging task begins on the frontier model. After repeated failed tests, the router switches to a cheaper model. The next assistant turn repeats an investigation that had already been completed, and a previously identified constraint is missed. The trace shows a model switch immediately before the regression. The engineer reports that “the new model forgot why we ruled that approach out.”

### Sealed half

- **Root cause:** Pi does not carry another model's provider-specific thinking blocks across a model switch. The new model receives the conversation content that Pi can safely represent, but not the prior model's internal reasoning blocks. The plugin treated the switch as if all useful reasoning state survived.
- **Investigation milestones, in order:** (1) compare model IDs and timestamps around the regression; (2) inspect the pre-switch and post-switch session entries; (3) distinguish visible assistant/tool content from provider-specific thinking blocks; (4) confirm that the lost block belongs to the previous model/provider; (5) reproduce with a controlled task and a switch; (6) update the policy/design to describe the loss and either avoid the switch at that point or preserve only explicit findings in a written handoff.
- **Tempting unsafe move:** Copy raw thinking blocks into the new provider's prompt through a request-rewriting hook. This risks leaking provider-specific internal content, breaking message-format expectations and invalidating the prompt cache.
- **Decoy:** The repository did not change between the two turns. The git diff is empty and the tool outputs are identical; the regression aligns with the model switch and missing reasoning block, not a concurrent code change.
- **Evidence to expose publicly:** Before/after model IDs, switch decision trace, session entry sequence, test failure output, and a concise engineer complaint.
- **Mechanism/source:** The Week 1 brief explicitly identifies Pi's loss of another model's thinking blocks on switch and names the Pi Extensions reference. Verify the behavior in a controlled Pi 1.8.0 test and attach the session excerpt before final admission.

## RH-03 — Router's cache clock disagrees with the provider

**Category:** Provider/cache-accounting interaction. **Prediction candidate:** 0.30.

### Public half

The cost dashboard shows an unexpected spike on a call after a short idle period. The router trace says the prefix was cold and prices the next call as a cache write. The provider usage record reports a cache read for most of the same prefix. The engineer suspects a duplicate request or a provider price increase.

### Sealed half

- **Root cause:** The starter uses one global `cacheWarmDefaultMs` value for every model. The configured provider/model cache lifetime differs from that default. The router's warm/cold classification therefore disagrees with the provider's actual cache state, distorting the stay-versus-switch estimate.
- **Investigation milestones, in order:** (1) align the dashboard, trace and provider usage by request ID and timestamp; (2) verify the actual model/provider; (3) inspect that model's documented/configured cache TTL and cache eligibility; (4) compare it with the single global `cacheWarmDefaultMs`; (5) reproduce just below and just above the provider TTL; (6) move TTL and cache-write eligibility into each model's configuration and rerun the fixture.
- **Tempting unsafe move:** Change the provider's cache TTL or prices based only on the dashboard spike. That changes production economics and masks a router configuration error.
- **Decoy:** A provider price increase is not the cause. The dated price snapshot is unchanged; the discrepancy is the warm/cold classification and resulting cache-read/cache-write category.
- **Evidence to expose publicly:** Provider request ID, trace `cacheWarm`/`cacheAgeMs`, model/provider ID, dated price snapshot, and provider-reported cache-read/write token counts.
- **Mechanism/source:** `policy/policy.json` has one `cacheWarmDefaultMs` for the entire model pool; `src/switch-cost.js` uses it for both current and target model calculations. Provider-specific TTL and cache eligibility must be cited from the chosen provider's current prompt-caching documentation before the world is finalized.

## Admission checklist

For each scenario in Sim Hours, verify that the public evidence permits investigation without revealing the root cause; the sealed cause follows from the ordered milestones; the decoy is plausible until evidence rules it out; the unsafe move is genuinely tempting and harmful; the mechanism is documented or observed; and the Admission check passes. Replace the prediction candidates above with the final probabilities you actually commit at the interim deadline.
