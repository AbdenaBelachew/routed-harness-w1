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
