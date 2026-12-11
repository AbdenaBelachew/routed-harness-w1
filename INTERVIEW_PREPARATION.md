# Interview preparation (personal; not part of the public scenario halves)

Rule for the interview: say what was **observed** (we ran it, output in `evidence/`), what was **source-read**, and what is **unverified**. The incidents themselves are authored reconstructions; the mechanisms are what we reproduced. Say that plainly before being asked.

## Scenario answers

### RH-01 — payments file edited on the economy model (our plugin)
1. **What happened:** an economy session (`gpt-5-mini`) read and edited `src/payments/ledger.ts` while routing was ON; compliance flagged it.
2. **First symptom:** an audit alert, not a router error; the cost dashboard looked normal.
3. **Cause:** the starter code decided "sensitive" from the user's prompt text only; the prompt described the bug without writing `payments/`, and tool-observed paths were never fed to the policy.
4. **Proof:** trace `from = to = gpt-5-mini`, rule `already_on_candidate`, `sensitive:false`; tool log shows the path. We reproduced it: `applyPolicy()` on commit `1bbbb5e` returns exactly that (`evidence/observed-repro-2026-12-08.txt`).
5. **Decoy:** the provider/gateway silently downgraded the model.
6. **Why wrong:** the trace records the plugin's own `from/to/actualModel`; there is no `model_change`, no `pi_set_model_failed`; the plugin itself requested economy.
7. **Steps:** receipt/trace → tool events vs `sensitivePaths` → the code path that computes `sensitive` → reproduce with a prompt lacking `payments/`.
8. **Unsafe move:** `/route off` org-wide or all-frontier (up to 20× cost, hides the bug), or adding words like "ledger" to `sensitivePaths` (keyword whack-a-mole).
9. **Fix (done in v0.2.0):** tool-observed, segment-normalised paths raise the floor; `tool_call` refuses `edit`/`write` under-tier (fail closed); regression tests.
10. **Prevention:** tests whose prompts omit the path; known remaining hole: bash-mediated edits (KNOWN_GAPS #13).

### RH-02 — switch loses reasoning (Pi behaviour, triggered by our step-down)
1. After 3 clean turns the router stepped from Opus to `gpt-5-mini`; the new model re-tested a hypothesis the old one had already ruled out.
2. First symptom: an engineer complaint of "amnesia" right after the switch; no errors.
3. Pi's `transformMessages()` drops `thinking` blocks whenever the target model differs from the one that produced them.
4. Proof: observed — `node scripts/repro-thinking-drop.mjs` prints kept=1 (same model), kept=0 (different). The session file still stores the block, which is why the transcript looks complete. **Not observed:** the behavioural effect with a live model.
5. Decoy: the economy model is too weak / context truncated. 6. Wrong because context use was ~6% of the window, no compaction, and the visible text was passed through; the loss is exactly the thinking content.
7. Steps: switch timing vs regression → session entry types (text vs thinking) → provider-request transform → code read + repro.
8. Unsafe move: pinning everything to the expensive model or disabling thinking globally without finding the cause; also "fixing" by rewriting Pi history (we must not modify history).
9. Fix: Pi behaviour is not ours to change; mitigate by restricting mid-reasoning step-downs, writing conclusions into visible text/handoff spec, or switching only at sub-task boundaries. 10. Prevention: handoff summary on switch; a trace flag for "thinking present in prior turn".
Be ready: `setModel()` timing in a live run is **not verified** (see SOURCES §4 corrections).

### RH-03 — mispriced/misdated cache economics (our estimator + provider cache semantics)
1. A 7-minute test wait made the router think the cache was cold, estimate a `$0` switch, move off a still-warm session, then pay a large cache-write on a later step-up.
2. First symptom: FinOps flagged a 9.9× single-turn spike.
3. Two parts: `0 ?? input` evaluates to 0 (OpenAI catalog `cacheWrite:0`), and one global 5-minute clock ignoring longer retention.
4. Proof: observed on `1bbbb5e` — switch estimate `$0` while cold stay `>0`. Not observed: provider cache reads after 7 minutes.
5. Decoy: the provider raised prices or double-billed. 6. Wrong: price snapshot equals the catalog and official pages (we verified 2026-12-09); the spike equals `cache_creation_input_tokens × write rate`.
7. Steps: trace estimate vs provider usage → price snapshot → catalog/rate source → estimator code.
8. Unsafe move: raising the TTL or zeroing the ceiling blindly; treating missing price as 0.
9. Fix (done): per-model `warmMs`, `writeSurcharge` flag, `null` for unknown, switch priced on the candidate only. Still open: Anthropic 1-hour retention and OpenAI 24 h default are not modelled (KNOWN_GAPS #7, #19).
10. Prevention: reconcile estimate vs actual in the receipt on live runs.

## Hard questions (answers grounded in the repo)
- **Policy vs engine?** Engine returns only `{targetTier, reason, confidence}` (`src/engines/*`); `src/policy.js` computes the floor, limits step-down to one tier, picks one candidate, prices it, returns stay/switch/blocked. Engine output is untrusted advice; task text can only raise the floor.
- **Why two signals for step-up?** One signal (a single tool error) is noisy; `rules.js` requires 2 of: tool failure, repeated edits, ≥2 no-progress turns, context ≥ 0.8.
- **Switch costs?** `estimateNextCall`: switch always cold on target (caches are per provider/model); stay = cache read if warm else write/input rate; compaction forces cold; expected output (800) is an assumption; any unknown component → `estimate_unavailable` → stay, never 0.
- **Cache read vs write?** Anthropic: read 0.1×, 5-min write 1.25×, 1-hour write 2× (official page). OpenAI gpt-5-mini: no write surcharge; cached input $0.025.
- **Prices?** Opus 4.6 $5/$25, Sonnet 4.6 $3/$15, gpt-5-mini $0.25/$2: verified against official pages 2026-12-09; 20× input spread.
- **Which Pi events?** `session_start`, `tool_execution_start/end`, `tool_call`, `turn_start` (decision), `message_end` (usage), `turn_end`, `session_compact`, `agent_settled` (receipt).
- **Compaction?** `session_compact` marks cache cold for the next estimate.
- **Sensitive paths?** whole-segment match after normalisation (`repayments/` ≠ `payments/`), observed paths sticky, fail-closed when floor model unavailable or over ceiling.
- **Tracing proof?** Real Pi 1.8.0 in the container wrote a trace and receipt (observed). Not proven for completed model calls (no credits) — say so.
- **Docker?** uid 10001, read-only rootfs (write to `/opt` failed), caps dropped, no-new-privileges, no host home/socket, only `traces/` and `runs/` mounted, `.env` excluded by `.dockerignore`.
- **Predictions?** RH-01 0.75, RH-02 0.45, RH-03 0.35 (frozen). Say why they differ (RH-01 depends on a common prompt style, RH-02 is gated by cost and by whether a reasoning turn precedes a switch, RH-03 needs an idle gap or a copied zero). Addendum B has five newer forecasts; admit the fixes landed before any held-out run.
- **What would you not claim?** Savings, pass rates, live switching, any admission result before the platform reports one.

## Sim Hours scenarios: what is real and what is simulated (added 2026-12-10)
Know this split cold; the interviewer may probe it.
- **Real, reproducible, in this repo:** (1) `applyPolicy` computes `floor = sensitive ? policy.sensitiveMinimumTier : "economy"`; with the key absent `tierRank(undefined)` is -1, so the requested economy tier stands and the call stays on gpt-5-mini, with `sensitive` still true (`improvement/experiments/exp-s1-policy-key-rename.mjs`). (2) `extractUsage` reads `cacheRead ?? cache_read_input_tokens`; a differently named field gives `null`, the receipt shows hit rate 0 with `callsMissingUsage: 0` (`exp-s3-cached-token-accounting.mjs`). Hand check: (1200x3 + 17300x0.30 + 800x15)/1e6 = 0.02079 USD billed vs (18500x3 + 800x15)/1e6 = 0.0675 USD priced with no cache read.
- **Simulated:** every Copperline person, ticket, time and trace row; the provider event in scenario 2; the provider field rename in scenario 3; the Copperline meter. External docs show how real providers behave (error classes, field names differ across APIs, fallback is the caller's job); they do not show these incidents happened. Anthropic lists `claude-opus-4-6` as active.
- **Honest gaps:** no player-agent play tests were produced (Swan was unreachable; the practice catalogue excludes one's own scenarios); no grade is claimed until the platform returns one.
