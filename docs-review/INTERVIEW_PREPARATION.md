# Interview preparation (rubric-oriented)

Separate from the root `INTERVIEW_PREPARATION.md`, which is unchanged. Answers use only facts in the repo; where the evidence is missing, say so plainly. That is what the calibration criterion rewards.

## 60-second summary
A Pi extension routes each turn to a model tier. An engine only advises. A separate policy module decides: allow-list, complete prices, cost ceiling, and a `frontier` floor for `payments/`, `auth/`, `security/`. It fails closed. A switch is priced assuming a cold cache on the target. We have unit/mocked tests (64), a real Pi 1.8.0 run in a hardened container, and live free-tier runs. We have **no** held-out A/B/Best results, so we claim no savings.

## Likely questions
**Q1. What did you actually prove?**
Pi loads the plugin and it writes traces and receipts (C3, C14). A `write` to `payments/` was blocked live (C15). Pi drops thinking blocks on a model change, reproduced on Pi's own function (C8). Not proven: any saving, any completed live switch, any cache read.

**Q2. What failed live?**
Three things: the model bypassed the `write` block with `bash` (fixed, re-run); the switch to Gemini returned HTTP 400, missing `thought_signature` (not fixed, recorded); and the estimator called the cache warm while Gemini reported `cacheRead=0` (cause unknown).

**Q3. Why does policy override the engine?**
Engine output is advice and can be wrong or be an LLM. A sensitive-path floor must not depend on a model's opinion. Task text cannot lower it.

**Q4. Scenario 1, floor stopped applying. Cause and fix?**
On the starter, the floor read only the latest user text; tool-observed paths were ignored, so a prompt without `payments/` stayed on economy (reproduced). Fix: floor from tool-observed paths plus a `tool_call` block. Remaining weakness: the plugin does not validate that the policy field names it reads still exist, so a renamed field is a risk I have not closed.

**Q5. Scenario 2, model changed mid-task?**
Two parts. Switching drops thinking blocks, and a cross-provider switch can hard-fail (observed). Separately, the plugin has **no** model-retirement or provider-error fallback path; I should not claim it handles retirement. A safe design is to fall back only to eligible models at or above the floor, otherwise block. Pausing all runners is not an acceptable fix.

**Q6. Scenario 3, cache reads zero?**
Observed: estimator warm, provider zero. I do not know why (candidates: prompt below the minimum cacheable size, no implicit caching, field not reported). Anthropic docs: total input = input + cache read + cache creation, so a meter reading one field can misreport. The plugin does not validate usage fields; that is a gap (#27). Pinning an API version would hide the symptom, not address the cause.

**Q7. How calibrated are your predictions?**
Eight forecasts, frozen before outcomes, with addenda. P-06 (bash mutation, 0.20) was too low: it happened in the first live sensitive test. I have not computed a Brier score, and several forecasts remain unresolved. That is a known weakness.

**Q8. What is the weakest rubric area?**
Results integrity (25%): the held-out runs, outcome join and repeated trials do not exist. I would not claim the system is cheaper or as good.

**Q9. What would you do with another week?**
Reconcile stale docs, add policy-schema validation, model-unavailable handling, usage validation; then one completed live switch; then outcome-joined A/B/Best on the shared tasks.

**Q10. How do you separate observed from inferred?**
Every claim in `CLAIMS.md` has a status (VERIFIED, SOURCE-READ, MOCKED, NOT VERIFIED). Prices are labelled point-in-time; the Nemotron price is a reference price; Pi-computed cost is not billed cost.

## Things not to say
- "It saves X%." No run supports it.
- "Switching works end to end." The only live switch failed.
- "Admission/grade is Y" beyond what you were told (37 -> 60); I have not seen the report.
- Nothing about keys or `.env` contents.

## Honest self-corrections worth volunteering
Stale test counts in some docs; an earlier SOURCES.md claim about `setModel` timing that had no retained script (marked unverified); my earlier note about a dangling C17 reference was mistaken (the `.trace.jsonl` exists).
