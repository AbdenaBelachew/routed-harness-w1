# Official rubric analysis (six categories, as supplied)

Basis: repo state at `main` plus 3 uncommitted doc/evidence files, inspected 2026-12-11. Nothing here is a platform-issued score.

## Read this first: what is and is not known
- **Known (from you):** initial grade 37/100, improved 60/100, latest submission Saturday evening.
- **Not available to me:** the grading report, per-category feedback, and the submitted scenario/sealed/rubric YAML. The Swan connection fails (expired token; `invalid_scope queues.manage` is a server-side error). So I **cannot** say which category lost how many points.
- **Unknown:** whether the 60 grades the repo, the Sim Hours scenario package, or both. The estimates below grade the **repo evidence** against the six categories. They are my estimates, not the grader's.

Formula: weighted points = (score/5) x weight. Max 100.

## Estimated result (evidence-based ranges)
| # | Category | Weight | Est. score | Weighted pts (range) |
|---|---|---:|---|---|
| 1 | Switch economics | 15 | 2-3 | 6.0-9.0 |
| 2 | Policy and engines | 15 | 3-4 | 9.0-12.0 |
| 3 | Context integrity | 10 | 2 | 4.0 |
| 4 | Results integrity | 25 | 1-2 | 5.0-10.0 |
| 5 | Calibrated claims and predictions | 25 | 3-4 | 15.0-20.0 |
| 6 | Explanation | 10 | 3-4 | 6.0-8.0 |
| | **Total** | 100 | | **45-63** |

The reported 60 sits near the top of this range. That fits, but does not confirm, any category split. Do not treat any single row as verified.

## Per category
Each block: what it tests, evidence found, strengths, weaknesses, what 5/5 needs, tests. Paths are relative to the repo root.

### 1. Switch economics (15%)
- **Evaluates:** whether switches are priced correctly and justified by measured benefit.
- **Evidence:** `src/switch-cost.js` (cache-aware: warm = cacheRead, cold = full/write price, missing price = null not 0), `policy/policy.json` (20x input spread), `policy/policy.free.json` (15x in / 23x out), `interim/SOURCES.md` s4-5 (prices checked against provider pages 2026-12-09/11), `test/switch-cost.test.js`.
- **Strengths:** the `cacheWrite:0` -> $0 bug was reproduced on the starter and fixed; a switch always prices a cold target cache; the receipt labels the pinned-model figure an estimate.
- **Weaknesses:** no measured saving anywhere (CLAIMS C12). No live *successful* switch (the one live step-up ended in HTTP 400, C21). Estimator said "warm" while Gemini reported `cacheRead=0` (C22). Anthropic 1h cache, OpenAI 24h/in-memory lifetimes, minimum-cacheable length not modelled (gaps #7, #19, #27). Fallback economics (price of an error retry) not modelled.
- **For 5/5:** one funded A/B on the held-out tasks showing cost and pass-rate per arm; estimator predictions compared with provider-reported cache fields on >=1 real switch; min-length and TTL per model.
- **Tests:** property test that estimate >= actual cold cost for any switch; replay of `free-gemini-ok.trace.jsonl` asserting the estimator flags the prefix as below the cacheable minimum; live: switch after 420 s idle (P-05).

### 2. Policy and engines (15%)
- **Evaluates:** whether policy (allow-list, floor, ceiling) is enforced over engine advice, and whether config and runtime agree.
- **Evidence:** `src/policy.js`, `src/router.js`, `src/engines/*`, `src/index.js` (`tool_call` guard incl. bash), `test/policy.test.js`, `test/extension.test.js`, `test/free-policy.test.js` (64 real tests pass), live floor block (C15) and bash bypass + fix (C16-17).
- **Strengths:** policy has final authority; fail-closed `blocked`; floor driven by tool-observed paths; engine failure falls back to rules; the live run found a real bypass and the fix was re-run live.
- **Weaknesses:** **no handling of a retired/unknown model or provider error** (grep of `src/` finds no retirement or 404 logic; `FallbackEngine` only covers the *engine*, not model fallback). The plugin never validates that a configured policy field name still exists (a renamed field would silently read as unset). Bash guard is a regex heuristic (gap #13). Policy load does not fail on unknown keys.
- **For 5/5:** strict policy schema (unknown/missing floor field = refuse to start), explicit model-unavailable path that falls back only to eligible tiers (never below floor), tests for each.
- **Tests:** load a policy with `sensitivePath` misspelled -> must error; simulate "model not found" from the provider on a sensitive task -> must not drop below frontier and must report `blocked`.

### 3. Context integrity (10%)
- **Evaluates:** whether task meaning, constraints and history survive a model change.
- **Evidence:** `scripts/repro-thinking-drop.mjs` (same model keeps 1 thinking block, different model 0, C8); `evidence/live/free-stepup-gemini-400.*` (C21); design choice "plugin never rewrites Pi's conversation".
- **Strengths:** the loss mechanism is reproduced against Pi's real function, not asserted.
- **Weaknesses:** no mitigation, only cost gating. Cross-provider switch mid tool-use hard-failed live. Context-window difference between models not checked (gap #11). Sub-task isolation is a spec builder only; no child session launched (gap #4). Constraint carry-over (e.g. the floor) across a switch is untested live.
- **For 5/5:** a live same-provider switch that completes with an equivalence check on the next answer; a guard that refuses a cross-provider switch when history holds foreign tool calls; a window check.
- **Tests:** request-payload capture on a switch (P-04); history containing foreign tool calls -> switch refused or history sanitised; window-too-small target -> ineligible.

### 4. Results integrity (25%)
- **Evaluates:** whether outputs are verified against the task and conclusions rest on real runs.
- **Evidence:** `RESULTS.md` and `HELDOUT.md` both say PENDING. `taskOutcome` is always null (gap #5). Live evidence = single runs (gap #29). `evidence/` traces and receipts are real and secret-scanned.
- **Strengths:** no numbers are fabricated; every figure traces to a file; usage null rather than 0; honest labelling of Pi-computed vs billed cost (gap #25).
- **Weaknesses:** the heaviest category has the thinnest evidence: no A/B/Best run, no outcome join, no task-level correctness check, no repeated trials, no successful post-switch completion. This is the largest recoverable point loss.
- **For 5/5:** held-out IDs copied unchanged, A/B/Best runs with outcome from the Harbor verifier, repeated trials, receipts joined to outcomes, `RESULTS.md` containing only measured output.
- **Tests:** a join test (trace + verifier result -> row); a rerun check that two runs of the same task produce comparable receipts; a check that `RESULTS.md` numbers all appear in a receipt file.

### 5. Calibrated claims and predictions (25%)
- **Evaluates:** claim-evidence match, uncertainty, forecast quality, fact vs inference.
- **Evidence:** `CLAIMS.md` (status per claim: VERIFIED / SOURCE-READ / MOCKED / NOT VERIFIED), `PREDICTIONS.md` (frozen table + addenda, never rewritten), `KNOWN_GAPS.md` (29 items).
- **Strengths:** this is the repo's best category. Forecasts frozen before outcomes; misses admitted in writing (P-06 at 0.20 was too low; the 400 was unforecast); stale claims marked FALSE-by-design (C13).
- **Weaknesses:** **stale text contradicts newer evidence**: `MEMO.md`, `CLAIMS.md` C1 and `KNOWN_GAPS.md` #2/#10/#14 still say 58 tests, "no live switch", "admission pending", "setModel timing unverified" (C20 observed it). Current test count is 64 (65 on host). Only 8 forecasts, no Brier score computed, no calibration table. Several forecasts (P-04, P-05) never resolved.
- **For 5/5:** one consistent status across every file; a computed Brier table; forecasts that cover each scenario's mechanism, written before the run that resolves them.
- **Tests:** a script that extracts every number in `MEMO.md`/`CLAIMS.md` and checks it against `npm test` output and evidence files; a Brier calculator over the forecast table.

### 6. Explanation (10%)
- **Evaluates:** clarity, traceable decisions, root cause, reproducibility.
- **Evidence:** `README.md`, `DESIGN.md`, `POLICY.md`, `FAILURES.md`, decision traces, `evidence/repro-starter-v0.1.0.mjs`, `scripts/*`.
- **Strengths:** reproduction scripts for each mechanism; decision traces carry a reason per turn; design rationale (policy over engine) is explicit.
- **Weaknesses:** same staleness as category 5; many documents overlap; root-cause chains in `FAILURES.md` are written for the starter, not the three submitted scenarios (which I cannot compare).
- **For 5/5:** one page per scenario: symptom -> trace line -> root cause -> fix -> test -> remaining risk, all links valid.
- **Tests:** link/path checker over all `.md` files; a "reproduce in one command" check per scenario.

## Highest-impact learning priorities for the remaining 70%
Ranked by (weight x gap x feasibility):
1. **Results integrity (25%, est. 1-2/5):** how an outcome-graded A/B/Best is run and joined to receipts. Needs the held-out task list.
2. **Calibration hygiene (25%, cheap):** reconcile stale statements, compute Brier, add forecasts per scenario mechanism. Hours, not days, and needs no funding.
3. **Policy robustness (15%):** strict policy schema and a model-unavailable path. Directly matches scenarios 1 and 2.
4. **Context integrity (10%):** cross-provider switch guard.
5. **Switch economics (15%):** one real successful switch with cache fields compared to the estimate.
