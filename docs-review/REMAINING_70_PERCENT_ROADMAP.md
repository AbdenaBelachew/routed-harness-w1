# Remaining ~70% roadmap

Assumption (unverified): the remaining work is held-out A/B/Best runs, results, final memo and the routing evaluation, as `RESULTS.md`, `HELDOUT.md` and `MEMO.md` imply. Effort figures are my rough estimates.

All items below are **proposals**. No file outside `docs-review/` has been touched. The Saturday submission is not modified and no resubmission is planned.

## Phase 0 - Unblock (30 min-1 h)
1. Obtain the grading report text and submitted scenario files (paste, or re-authenticate Swan; the `queues.manage` scope error needs the platform side).
2. Get the shared held-out task IDs for `HELDOUT.md`.
3. Approve a separate working copy (suggest a git branch or a sibling folder).

## Phase 1 - Free, high-leverage fixes (1-2 days, no funding)
| # | Work | Rubric | Verify with |
|---|---|---|---|
| 1 | Reconcile stale docs (test count, live status, `setModel` timing) | Claims 25, Explanation 10 | doc-vs-evidence checker script |
| 2 | Brier script and calibration table; new forecasts per scenario mechanism, written before runs | Claims 25 | script output |
| 3 | Strict policy schema (unknown/missing floor field -> refuse to start) | Policy 15 / S1 | misspelled-field test |
| 4 | Model-unavailable path that cannot fall below the floor, reports `blocked` | Policy 15 / S2 | simulated 404/retired test |
| 5 | Usage-field validator (flags absent/renamed cache fields; min-cacheable check) | Economics 15 / S3 | replay-trace tests |
| 6 | Refuse or sanitise cross-provider switch when history has foreign tool calls | Context 10 | Gemini-400 replay test |

## Phase 2 - Evidence (several days, needs key + task list)
| # | Work | Rubric |
|---|---|---|
| 7 | One completed live switch and one real cache read, compared with estimator | Economics, Context |
| 8 | Outcome join: trace + Harbor verifier result per task | Results 25 |
| 9 | A / B / Best on the shared held-out tasks, repeated trials where budget allows | Results 25 |
| 10 | `RESULTS.md` strictly from receipts; `MEMO.md` rewritten from results | Results, Claims, Explanation |

## Phase 3 - Close-out
Resolve P-04/P-05/P-06 with real runs and score all forecasts; final claims audit (every number traced to a file).

## Dependencies
Phase 1 is independent. 7 needs a funded or free-tier route and item 6. 8 and 9 need the task list and Harbor adapter proof (gap #9). 10 needs 9.

## Suggested order if time is short
Items 1, 2, 3, 4 (cheapest points: Claims and Policy) -> 8 -> 9.
