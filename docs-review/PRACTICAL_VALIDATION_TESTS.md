# Practical validation tests (proposed; none implemented here)

Each test states the rubric category, input, expected result, and where it would live. Run only in a separate working copy.

| ID | Category | Scenario | Test | Pass condition |
|---|---|---|---|---|
| T1 | Policy | S1 | Load a policy whose floor key is misspelled / renamed | startup error or sensitive tasks treated as blocked; never silently "no floor" |
| T2 | Policy | S1 | Prompt without `payments/`, tool edits `payments/x.js` | decision `sensitive:true`, tier = frontier or `blocked` (exists as mocked test; add live) |
| T3 | Policy | S1 | Bash `sed -i` / redirect / `tee` on `auth/` while under-tier | blocked (bash guard); add obfuscated forms to document limits |
| T4 | Policy | S2 | Provider returns "model not found/retired" for the frontier model on a sensitive task | outcome `blocked` or retry on another *eligible frontier* model; never silently economy |
| T5 | Policy | S2 | Pause all runners as the "fix" | not offered as a router behaviour; documented as unsafe |
| T6 | Context | S2 | History holds Nemotron tool calls, switch to Gemini | switch refused or history sanitised; no HTTP 400 |
| T7 | Context | S2 | Same-provider switch after a thinking turn; capture outgoing payload | confirms or refutes P-04 |
| T8 | Economics | S3 | Replay `free-gemini-ok.trace.jsonl` | estimator flags "below minimum cacheable size / unverified", not "warm read" |
| T9 | Economics | S3 | Usage object with renamed cache fields | receipt shows `null` + a warning, not `0` |
| T10 | Economics | S3 | Sum rule: total input = input + cacheRead + cacheCreation | hit-rate computed from the sum |
| T11 | Economics | all | Switch estimate vs provider usage on one real switch | error reported; ratio logged |
| T12 | Results | all | Trace + Harbor outcome join | one row per task, `taskOutcome` non-null |
| T13 | Results | all | Two isolated trials of the same task | both receipts present; pass^k computed |
| T14 | Claims | all | Script compares every number in `MEMO.md`/`CLAIMS.md` to `npm test` and evidence files | zero mismatches |
| T15 | Claims | all | Brier over the forecast table | printed score per forecast set |
| T16 | Explanation | all | Link/path checker across `*.md` | no broken references |

Grading advice from the evals article (read earlier, partly truncated): grade the outcome, not the exact path; isolate trials; read transcripts; build 20-50 tasks from real failures. T4, T6, T8 and T9 come directly from observed failures.
