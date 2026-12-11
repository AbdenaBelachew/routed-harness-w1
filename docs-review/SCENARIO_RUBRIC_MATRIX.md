# Scenario x rubric matrix

**Limit:** I could not read the submitted scenario/sealed/rubric files. Scenario descriptions come from your message and from the platform's published component faults (`policy_field_renamed`, `fallback_ignores_floor`, `model_retired`, `usage_fields_renamed`). The cells rate how well the **repo evidence** covers each scenario under each category, not how the submitted YAML scored.

Legend: Strong = observed live or reproduced on real code; Partial = mocked/read/inferred; Weak = nothing or contradicted; n/a = category barely touches the scenario.

| | S1 The floor that stopped applying | S2 The model that changed mid-task | S3 The cache that reads zero |
|---|---|---|---|
| **Switch economics (15)** | Partial: a floor-forced step-up costs more by design; priced in the estimator, but never completed live | Weak: no price for an unplanned (error-driven) fallback; retire-then-fallback cost not modelled | Partial: estimator/actual mismatch observed (C22, Gemini `cacheRead=0` vs "warm"); cause unproven |
| **Policy and engines (15)** | **Strong**: starter bug reproduced (`already_on_candidate`), tool-observed floor, live block (C15), bash bypass found and fixed | **Weak**: no model-unavailable path; no check that a fallback respects the floor | Weak: no validation that provider usage fields are present/renamed; plugin trusts Pi's normalised `Usage` |
| **Context integrity (10)** | n/a mostly; forced switch hit Gemini 400 (C21) | Partial: thinking drop reproduced (C8); cross-provider failure observed; no mitigation | n/a (usage metering, not conversation) |
| **Results integrity (25)** | Partial: live evidence, single run | Weak: only the failed switch, no completed fallback outcome | Partial: real receipts show `cacheRead 0`; decoy/cause not isolated (no controlled rerun) |
| **Calibrated claims (25)** | Strong: RH-01 forecast 0.75, outcome recorded in an addendum; P-06 miss admitted | Partial: P-04 unresolved; unforecast failure mode logged as a lesson | Partial: RH-03 scored on the `$0` bug, TTL half unobserved; P-05 untested |
| **Explanation (10)** | Strong: repro script + trace + fix + test chain exists | Partial: mechanism explained, no end-to-end trail for "retired model" | Partial: observation stated, root cause explicitly "NOT verified" (honest, incomplete) |

## Reading the matrix
- S1 is the best-supported: every link (reproduce -> fix -> live check) exists.
- S2 is the weakest *in code*: the plugin has no model-retirement handling at all, so any grading of "does the fallback respect the floor" has no real implementation behind it here.
- S3 is a measurement problem: we observed the symptom (zero cache reads) but not its cause, and the plugin has no usage-field validation. The Anthropic docs say total input = `input_tokens` + `cache_read` + `cache_creation`, so a meter reading only `input_tokens` would look like "zero cached".
- Scenarios are **not** equal; do not budget effort evenly.
