# Claims and confidence

No performance, savings or pass-rate claims are made. A claim appears below only with its evidence and one status: VERIFIED (we ran it), SOURCE-READ (read from installed code/catalog, not executed), MOCKED (only against a fake Pi), NOT VERIFIED.

| # | Claim | Evidence | Status |
|---|---|---|---|
| C1 | Unit + mocked-Pi tests pass: 58 tests (59 with `npm test` on host, which also loads `test/helpers.js`) | `npm test` 2026-12-08, same 58 in Docker | VERIFIED |
| C2 | `npm audit`: 0 vulnerabilities | `npm audit` 2026-12-08 | VERIFIED (point in time) |
| C3 | Pi 1.8.0 loads the extension inside the hardened container, makes a routing decision and writes a trace and receipt. **No model call completed** (401 for a fake key; earlier runs: no credits) | `evidence/observed-repro-2026-12-08.txt` | VERIFIED for load/decision/trace/receipt; completed task execution NOT VERIFIED |
| C4 | Container: uid 10001, read-only rootfs (write to `/opt` fails) | same file | VERIFIED; cap-drop / no-new-privileges set by flags/compose, not independently probed |
| C5 | Invalid-key call: provider 401, plugin does not crash, receipt shows `failedCalls: 1`, usage `null` | same file | VERIFIED (fake key; one provider) |
| C6 | Sensitive-path floor (tool-observed, segment-matched), fail-closed block, pin/off semantics, step-up needs 2 signals, step-down limited to one tier | `test/policy.test.js`, `test/extension.test.js` | MOCKED |
| C7 | Missing price/usage is never 0 | `test/switch-cost.test.js`, `test/extension.test.js`, C5 | MOCKED (C5 live for usage) |
| C8 | Pi drops prior-model thinking blocks on a model change | `scripts/repro-thinking-drop.mjs` calls Pi's real `transformMessages()` | VERIFIED (function level; no live provider) |
| C9 | Prices match Pi 1.8.0 catalog **and** the providers' official pricing pages (opus-4-6 $5/$25, sonnet-4-6 $3/$15, gpt-5-mini $0.25/$2; cache read/write as in POLICY.md); ratio 20× input | `interim/SOURCES.md` §4 (fetched 2026-12-09), `node scripts/catalog.mjs` | VERIFIED (point in time; OpenAI page fetch was truncated) |
| C10 | A live routing switch works end-to-end | — | NOT VERIFIED (no credits) |
| C11 | `setModel()` mid-run timing | — | NOT VERIFIED |
| C12 | Any cost saving vs a pinned model | — | NOT VERIFIED; the receipt figure is an ESTIMATE |
| C13 | Bash-mediated edits to sensitive paths are blocked | — | **FALSE by design**: only `edit`/`write` are intercepted (KNOWN_GAPS #13) |
