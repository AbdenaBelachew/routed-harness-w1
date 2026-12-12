# Claims and confidence

No performance, savings or pass-rate claims are made. A claim appears below only with its evidence and one status: VERIFIED (we ran it), SOURCE-READ (read from installed code/catalog, not executed), MOCKED (only against a fake Pi), NOT VERIFIED.

| # | Claim | Evidence | Status |
|---|---|---|---|
| C1 | Unit + mocked-Pi tests pass: 124 tests on the latest host run | `npm test` after adding the results-builder tests, 2026-12-12 | VERIFIED (host suite only; Docker not rerun after this fix) |
| C2 | `npm audit`: 0 vulnerabilities | `npm audit` 2026-12-08 | VERIFIED (point in time) |
| C3 | Pi 1.8.0 loads the extension inside the hardened container, makes a routing decision and writes a trace and receipt. **No model call completed** (401 for a fake key; earlier runs: no credits) | `evidence/observed-repro-2026-12-08.txt` | VERIFIED for load/decision/trace/receipt; completed task execution NOT VERIFIED |
| C4 | Container: uid 10001, read-only rootfs (write to `/opt` fails) | same file | VERIFIED; cap-drop / no-new-privileges set by flags/compose, not independently probed |
| C5 | Invalid-key call: provider 401, plugin does not crash, receipt shows `failedCalls: 1`, usage `null` | same file | VERIFIED (fake key; one provider) |
| C6 | Sensitive-path floor (tool-observed, segment-matched), fail-closed block, pin/off semantics, step-up needs 2 signals, step-down limited to one tier | `test/policy.test.js`, `test/extension.test.js` | MOCKED |
| C7 | Missing price/usage is never 0 | `test/switch-cost.test.js`, `test/extension.test.js`, C5 | MOCKED (C5 live for usage) |
| C8 | Pi drops prior-model thinking blocks on a model change | `scripts/repro-thinking-drop.mjs` calls Pi's real `transformMessages()` | VERIFIED (function level; no live provider) |
| C9 | Prices match Pi 1.8.0 catalog **and** the providers' official pricing pages (opus-4-6 $5/$25, sonnet-4-6 $3/$15, gpt-5-mini $0.25/$2; cache read/write as in POLICY.md); ratio 20× input | `interim/SOURCES.md` §4 (fetched 2026-12-09), `node scripts/catalog.mjs` | VERIFIED (point in time; OpenAI page fetch was truncated) |
| C10 | A live Gemini-to-NVIDIA routing switch works end-to-end in a local Harbor smoke | `harbor/jobs/rh-smoke-receipt-fix-20261212/`, matching trace and receipt | VERIFIED for this smoke only; not a held-out benchmark |
| C11 | `setModel()` at `turn_start` affects the current turn's request | `evidence/live/free-stepup-gemini-400.*` and 2026-12-12 Harbor switch trace | VERIFIED in observed runs; not a universal timing guarantee |
| C12 | Any cost saving vs a pinned model | — | NOT VERIFIED; the receipt figure is an ESTIMATE |
| C13 | Bash-mediated edits to sensitive paths are blocked | — | **FALSE by design**: only `edit`/`write` are intercepted (KNOWN_GAPS #13) |
| C14 | Real Pi 1.8.0 + plugin + real provider call (NVIDIA Nemotron 3.5 Lightning, free route): decision, real usage (1543 in / 25 out, cost 0), trace, receipt | `evidence/live/free-nemotron-ok.*` | VERIFIED (one model, one provider) |
| C15 | Live fail-closed: three `write` calls to a `payments/` path were blocked while under-tier | `evidence/live/free-sensitive-bash-bypass.*` | VERIFIED |
| C16 | Live bypass found: the same session wrote a `payments/` path with `bash` before the guard covered bash | same files | VERIFIED (observed failure) |
| C17 | After the bash guard, all mutating bash attempts on `payments/` were blocked live; the model wrote only non-sensitive paths | `evidence/live/free-sensitive-after-bash-guard.*` | VERIFIED; heuristic, bypassable (KNOWN_GAPS #13) |
| C18 | Free pool (Nemotron 3.5 Lightning / Gemini 3.5 Flash Lite): two providers, 15× input and 23× output spread at configured reference/standard prices | `policy/policy.free.json`, `interim/SOURCES.md` §5, `test/free-policy.test.js` | VERIFIED against recorded pricing sources 2026-12-11; NVIDIA price is a reference price |
| C19 | Real Gemini 3.8 Flash calls through Pi: 3 calls, usage captured (4589 in / 208 out), Pi-reported cost $0.0042 | `evidence/live/free-gemini-ok.*` | VERIFIED for the recorded run. Pi computes that cost from catalog rates; it is not a billed figure |
| C20 | Live sensitive step-up: with a `payments/` write blocked, the router switched Nemotron -> Gemini 3.8 Flash at `turn_start` and the same turn's request went to Gemini | `evidence/live/free-stepup-gemini-400.*` | VERIFIED (one run; the Gemini request then failed with HTTP 400) |
| C21 | That first Gemini call **failed**: HTTP 400 "Function call is missing a thought_signature"; Pi's Google serializer signs only same-model tool calls | same files; `google-shared.js` read | VERIFIED (observed failure, cross-provider switch mid tool-use) |
| C22 | Estimator vs actual: estimator said cache warm on turns 2-3 of a Gemini run; provider reported `cacheRead = 0` every turn (prefix ~1.3-1.8k tokens) | `evidence/live/free-gemini-ok.trace.jsonl` | VERIFIED mismatch; cause (minimum cacheable size / no implicit caching) NOT verified |
| C23 | Pin, routing-off, cost ceiling, cache reads in a live session | — | NOT RUN |
| C28 | Live fresh-context sub-task: a real child Pi process ran on the economy model (nemotron), answered `READY NONE`; the canary planted in the parent transcript was absent from child prompt and output; parent transcript hash and model unchanged | `evidence/live/subtask-live.json`, `scripts/subtask-live.mjs` | VERIFIED (one run, one model; child cost not yet added to the parent receipt, KNOWN_GAPS #4) |
| C24 | Fresh-context sub-task: child input is built from the spec only; parent transcript hash and parent model are unchanged; sensitive sub-tasks route to `frontier`; blocked floor never calls the runner | `test/subtask.test.js`, `test/extension.test.js` (canary strings) | MOCKED (injected runner; no live child Pi run) |
| C25 | Worked switch example (warm 20k: stay $0.030 vs switch $0.087; cold 150k: $0.958 vs $0.575) matches the estimator | `node scripts/switch-example.mjs`, DESIGN.md | VERIFIED (arithmetic; prices are configured, not billed) |
| C26 | Brier 0.156 on 5 resolved of 8 forecasts (always-0.5 baseline 0.250) | `node scripts/brier.mjs`, PREDICTIONS.md Addendum F | VERIFIED arithmetic; n too small to claim calibration |
| C27 | Held-out A/B/Best pass rate, cost or savings | `RESULTS.md` | **NOT RUN** — no held-out result exists |
