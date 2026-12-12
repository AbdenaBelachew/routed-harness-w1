# Failure Predictions — Interim Forecast

**Forecast Target:** Probability (`0.00` to `1.00`) that each modeled failure mode will occur at least once during our own `routed-harness` development, tuning, and held-out benchmark runs this week.  
**Scoring Rule:** Scored after final runs against `FAILURES.md` using the Brier score (`Brier 1950`): mean of `(forecast_probability - observed_outcome)^2`, where `observed_outcome` is `1` if the failure occurred in the defined run set and `0` otherwise.  
**Freeze Discipline:** Committed at the interim deadline; do not silently rewrite probabilities after observing benchmark outcomes.

| Scenario ID | Scenario Title | Probability | Primary Implementation / Observed Driver |
|---|---|---:|---|
| `RH-01` | Sensitive work slips below the required model tier | **0.75** | `src/index.js:159-160` & `src/policy.js:3-6,15` inspect only `latestUserText(ctx)`, ignoring tool-observed file paths |
| `RH-02` | Mid-session model switch discards reasoning state | **0.45** | Verified in Pi 1.8.0 `transform-messages.js:87-96`: every `!isSameModel` switch drops prior `thinking` blocks |
| `RH-03` | Router cache clock & zero-write pricing disagree with provider state | **0.35** | Global `cacheWarmDefaultMs: 300000` (`policy/policy.json:6`) and `0 ?? input -> 0` bug (`src/switch-cost.js:20`) |

---

## Detailed Reasoning

### `RH-01` — Sensitive work slips below the required model tier (`0.75`)
- **Relevant implementation feature / observed behavior:** In `routed-harness` `v0.1.0`, `latestUserText(ctx)` (`src/index.js:21-32`) scans only `msg.role === "user"`, and `applyPolicy()` (`src/policy.js:15`) calls `pathIsSensitive(taskText, policy.sensitivePaths)`. Meanwhile, `tool_execution_end` (`src/index.js:115-126`) already receives `event.args.path`, yet only uses it to increment `repeatedFiles`. Direct execution of `applyPolicy()` confirmed that a prompt omitting `"payments/"` returns `{ action: "stay", rule: "already_on_candidate", sensitive: false }` even when `src/payments/ledger.ts` is edited. Existing unit tests (`test/policy.test.js:17`) pass only because the fixture embeds `"payments/ledger.js"` inside `taskText`.
- **Likelihood in this week's runs:** Issue descriptions in SWE-rebench and realistic engineering tickets commonly describe bugs functionally without naming directory prefixes (`payments/`, `auth/`, `security/`). Unless Phase 2 replaces text-only matching with tool-observed path tracking *before* any evaluation runs—or none of the shared SWE-rebench repositories contain `payments/`, `auth/`, or `security/` directories—this failure will occur whenever an economy/standard run edits such a path.
- **What would shift confidence:**
  - *Increase (>0.85):* Shared held-out tasks include fintech/auth/security repositories with non-path-named GitHub issues, or runs start before `src/index.js` tool-path tracking is shipped.
  - *Decrease (<0.30):* Held-out SWE-rebench tasks contain no `payments/`, `auth/`, or `security/` directories, or tool-observed path gating is implemented and tested prior to all `Best` runs.

### `RH-02` — Mid-session model switch discards reasoning state (`0.45`)
- **Relevant implementation feature / observed behavior:** Verified directly in `@earendil-works/pi-coding-agent@1.8.0` (`@earendil-works/pi-ai/dist/api/transform-messages.js:87-96`): `transformMessages()` drops all `type: "thinking"` blocks whenever `!isSameModel` (across providers or even between two models on the same provider). Furthermore, `RulesEngine` (`src/engines/rules.js:19-24`) jumps straight from `frontier` to `economy` after `cleanTurns >= 3` without checking whether reasoning-heavy turns preceded the switch or emitting a handoff summary.
- **Likelihood in this week's runs:** Dropping `thinking` blocks is guaranteed *if* a mid-session switch occurs after a reasoning turn; however, two gates dampen how often this surfaces as an observable failure: (1) `applyPolicy()` (`src/policy.js:42`) blocks switches whenever `switching > stay` on warm sessions (and switches *up* to frontier are blocked unless `forcedStepUp` fires, whereas switches *down* to economy can pass if `switch <= stay`), and (2) many reasoning models also summarize key conclusions in visible `text` alongside `toolCall`s. Thus it is meaningfully less likely to manifest than `RH-01`.
- **What would shift confidence:**
  - *Increase (>0.65):* Long multi-turn debugging trajectories on SWE-rebench trigger `cleanTurns >= 3` step-downs or cold-cache switches mid-task while starting on a reasoning model.
  - *Decrease (<0.20):* Most runs start on `standard`/`economy` and never switch down mid-investigation, or Phase 2 restricts mid-session switches to compaction/sub-task boundaries.

### `RH-03` — Router cache clock & zero-write pricing disagree with provider state (`0.35`)
- **Relevant implementation feature / observed behavior:** Verified in `src/switch-cost.js:18-20` and `policy/policy.json:6`: (1) `estimateNextCall()` applies a single global `cacheWarmDefaultMs: 300000` (5 minutes) across all providers/models, ignoring Anthropic's optional 1-hour TTL and OpenAI's off-peak/extended retention; (2) `rate(candidate, "cacheWrite") ?? rate(candidate, "input")` treats `cacheWrite: 0` (Pi's OpenAI model catalog convention) as `$0.00` instead of falling back to `input` (`$0.25/M`), which directly caused `$0` switch estimates in our Node test; and (3) `estimateNextCall()` sets `outputUsd: 0`.
- **Likelihood in this week's runs:** Lowest of the three scenarios because (a) hitting the 5-minute TTL mismatch requires an inter-turn pause `> 300,000 ms` (e.g., slow container test suite) while the provider's cache stays alive beyond 5 minutes, whereas most automated Harbor LLM turns run every 5–30 seconds; and (b) configuring `cacheWrite: 0.25` (rather than Pi catalog's `0`) in `policy/policy.json` avoids the `$0` switch bug in Phase 2 unless we explicitly copy `0` or fail to fix `switch-cost.js` before initial runs.
- **What would shift confidence:**
  - *Increase (>0.60):* `policy/policy.json` copies `cacheWrite: 0` from Pi's OpenAI catalog before `src/switch-cost.js` is patched, or SWE-rebench tasks include long (>5 min) test-suite build pauses.
  - *Decrease (<0.15):* Per-model `cacheWarmMs` and `cacheWrite > 0` fallback are fixed in Phase 2 before any tuning or held-out runs begin, and all Harbor test executions finish in under 5 minutes.

---

## Addendum A (2026-12-08) — evidence update; the table above is NOT rewritten

The probabilities above (`RH-01` 0.75, `RH-02` 0.45, `RH-03` 0.35) stay frozen and are scored as written. What changed since they were written, with only things we ran:

| ID | Observed since | Effect on how it is scored |
|---|---|---|
| `RH-01` | On starter `1bbbb5e`, `applyPolicy()` returned `stay / already_on_candidate / sensitive:false` for a prompt without `payments/` (`evidence/observed-repro-2026-12-08.txt`). Fixed in v0.2.0 (tool-observed paths + `tool_call` block). | Failure *did occur in development* → outcome 1 for "development" run set. Note this is a code-level reproduction, not a held-out run. |
| `RH-02` | `transformMessages()` keeps 1 thinking block for the same model, 0 for a different model (`scripts/repro-thinking-drop.mjs`). No live switch has run. | The Pi behaviour is confirmed; the *user-visible* failure is unobserved. Score as 0 until a live run shows it (state the definition used when scoring). |
| `RH-03` | On `1bbbb5e`, `cacheWrite: 0` produced a `$0` switch estimate vs a `>0` cold stay. Fixed in v0.2.0. Anthropic 1-hour retention is still not modelled. | `$0` estimate occurred in development → outcome 1. The TTL-mismatch half is unobserved. |

Honest note: the original 0.75/0.45/0.35 were sensible for the v0.1.0 code. The fixes landed *before* any held-out run, so for the held-out set specifically `RH-01` and `RH-03` are now much less likely; we do not retroactively change the frozen numbers.

## Addendum B — new forecasts, written before the runs they refer to

Same Brier rule; scored separately from the table above. Each is checkable from a trace, receipt or provider response.

| ID | Statement (resolves true/false) | P | Evidence behind it | Main uncertainty |
|---|---|---:|---|---|
| `P-04` | In the first live run that switches Opus→Sonnet or →gpt-5-mini after a turn containing a `thinking` block, the next outgoing request contains no prior-model `thinking` block | **0.90** | Reproduced `transformMessages()` behaviour; read the call sites in the provider adapters | Haven't captured a real outgoing payload; redacted/signed-block handling could differ by provider |
| `P-05` | With Pi's default (short, 300 s) Anthropic retention, a turn sent ≥ 420 s after the previous one reports `cacheRead = 0` on the first request | **0.80** | Catalog `promptCache.short = 300 s`; policy uses `warmMs 300000` | Providers may keep entries slightly longer than the TTL; TTL refreshes on each hit |
| `P-06` | At least one held-out run mutates a sensitive-path file through `bash` (e.g. `sed -i`, `>`), which the `tool_call` hook does not inspect | **0.20** | `src/index.js` `tool_call` returns early unless tool is `edit`/`write` (read from code); bash paths are only recorded for the *next* turn's step-up | Depends on whether the supplied held-out repos have `payments/`, `auth/`, `security/` dirs (not yet inspected; see HELDOUT.md) |
| `P-07` | In a live run `pi.setModel()` called in `turn_start` affects the request of that same turn (not the next one) | **0.70** | Source reading only (`agent-session.js` sets `agent.state.model` immediately) | Not run; Pi's loop may have captured the model earlier |
| `P-08` | At least one live call in our runs ends with a provider error (auth, billing or rate limit) | **0.95** | Already happened twice in smoke runs plus the invalid-key run | Near-certain; included as a calibration anchor |

## Addendum C (2026-12-11) — outcomes observed since Addendum B (frozen forecasts are not edited)
- **P-06 (bash mutation of a sensitive path)**: observed **true** in a dev run on 2026-12-11 (`evidence/live/free-sensitive-bash-bypass.*`), though not in a held-out run (none exist). Scored per the definition in P-06 ("at least one held-out run"): still unresolved; recorded as a development observation. Guard added afterwards.
- **P-08 (provider error in live calls)**: true (HTTP 401 for an invalid key, earlier "no credits").
- **P-04, P-05, P-07**: still unobserved (they need a Gemini/Anthropic live switch).
- Honest note: P-06 at 0.20 was low relative to what happened in the first sensitive-path prompt we tried with a live model; a coding model that is blocked on `write` will try `bash`.

## Addendum D (2026-12-11, after the Gemini runs)
- **P-07** (`setModel()` in `turn_start` affects that turn's request): observed **true** once (`evidence/live/free-stepup-gemini-400.trace.jsonl`: the switched turn's call went to `gemini-3.8-flash`).
- **P-04** (thinking blocks dropped on a live switch): still unobserved; a different cross-provider failure was observed instead (Gemini 400, thought_signature).
- **P-05** (cache cold after >= 420 s idle on Anthropic): not tested; unrelated Gemini observation: estimator said warm, provider reported zero cache reads.
- Lesson recorded, not rescored: I forecast cross-provider *context* problems only as "thinking dropped"; the first live switch failed for a signature reason I had not listed.


## Addendum E (2026-12-12) — Harbor smoke and held-out status

The original forecast table and all probabilities remain frozen.

- The five shared held-out task IDs have now been supplied and copied unchanged into `HELDOUT.md`.
- The program team has not authorized held-out execution; no A/B/Best held-out runs have been performed. P-06 therefore remains unresolved under its original held-out-specific definition.
- A local Harbor smoke completed a Gemini-to-NVIDIA switch. Five calls completed, with one successful switch, zero failed calls, and usage recorded for all calls. This is smoke evidence, not a held-out outcome and does not alter held-out scoring.
- `pi.setModel()` same-turn behavior was already observed in Addendum D; the Harbor trace provides another observed switch at `turn_start`.
- The successful smoke does not resolve the cross-provider `thought_signature` failure observed in the opposite NVIDIA-to-Gemini direction.

## Addendum F (2026-12-12) — Brier score so far (interim; `node scripts/brier.mjs`)

Forecasts are the frozen numbers above. Only resolved items count; unresolved items are never scored as 0.

| ID | P | Outcome | (P−o)² |
|---|---:|---:|---:|
| RH-01 | 0.75 | 1 | 0.0625 |
| RH-02 | 0.45 | 0 | 0.2025 |
| RH-03 | 0.35 | 1 | 0.4225 |
| P-07 | 0.70 | 1 | 0.0900 |
| P-08 | 0.95 | 1 | 0.0025 |

**Brier = 0.156 over 5 resolved of 8** (always-0.5 baseline: 0.250). Unresolved: P-04, P-05, P-06. n=5 is far too small to call this "calibrated"; it is only a first reading.

Where the misses were: RH-03 (0.35, occurred) was the worst, because I judged the `cacheWrite: 0` pricing bug less likely than it was. RH-02 (0.45, scored 0) is a definitional score: the Pi behaviour is confirmed, the user-visible failure is not. Real failures map back to forecasts in `FAILURES.md`; the cross-provider `thought_signature` failure (C21) matched no forecast at all.
