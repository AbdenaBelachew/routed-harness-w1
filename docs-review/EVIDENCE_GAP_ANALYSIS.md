# Evidence gap analysis

Separates what exists (observed), what is reasoned (inferred), and what is a recommendation. Gap IDs match `KNOWN_GAPS.md` where one exists.

## A. Observed (we ran it; file exists)
| Fact | File |
|---|---|
| 64 real tests pass (65 on host), `npm audit` 0 | `npm test` 2026-12-11 |
| Pi 1.8.0 loads the extension in a hardened container, writes trace and receipt | `evidence/observed-repro-2026-12-08.txt` |
| Live Nemotron and Gemini calls with usage | `evidence/live/free-*-ok.*` |
| `write` to `payments/` blocked 3x live; bash bypass observed, then blocked | `evidence/live/free-sensitive-*` |
| Same-turn `setModel` effect; Gemini HTTP 400 on switch | `evidence/live/free-stepup-gemini-400.*` |
| Estimator "warm" vs provider `cacheRead=0` | `evidence/live/free-gemini-ok.trace.jsonl` |

## B. Contradictions inside the repo (fix first, free)
| Where | Says | Newer evidence |
|---|---|---|
| `MEMO.md` | 58 tests; "admission pending"; no live run | 64 tests; live runs exist; you report admission done |
| `CLAIMS.md` C1 | 58 tests | 64/65 |
| `KNOWN_GAPS.md` #2 | `setModel` timing unverified | C20 observed same-turn effect |
| `KNOWN_GAPS.md` #1, #14 | no live completion/switch | partly superseded by #21 (still no *successful* switch) |
| `KNOWN_GAPS.md` #10/#16 | admission NOT RUN | per your statement, admitted; I cannot verify |
| `CLAIMS.md` C17 | cites `free-sensitive-after-bash-guard.*` | the `.trace.jsonl` exists; no `.tools.txt` for it (earlier I wrongly called this dangling) |

## C. Missing evidence, ranked by rubric weight
| Gap | Category | Needs | Free? |
|---|---|---|---|
| No held-out A/B/Best, no outcome join (#5, #9) | Results (25) | task list, key, time | no |
| No completed live switch (C10/C21) | Economics, Context | fix/guard + one run | free route |
| No model-retirement / provider-error handling | Policy (15), S2 | code + tests | yes |
| No policy-field validation (renamed field = silent unset) | Policy, S1 | code + tests | yes |
| No usage-field validation / min-cacheable check (#27) | Economics, S3 | code + tests | yes |
| Unresolved forecasts P-04, P-05, P-06 (held-out) | Claims (25) | live runs | partly |
| No computed Brier / calibration table | Claims | script | yes |
| Single runs, no pass^k (#29) | Results | repeated trials | partly |
| Sub-task child session not launched (#4) | Context | implementation | yes |
| Cache lifetimes for OpenAI/Gemini unknown or unmodelled (#8, #19, #22) | Economics | docs + config | yes |

## D. Inferences I have not verified
- The 60/100 breakdown. 
- That scenario-grading and repo-grading are separate (or the same).
- That "remaining 70%" means held-out runs, results and memo (repo docs say so; your Sim Hours instructions may differ).
- That zero Gemini cache reads come from prompt size; I only know it happened.

## E. Recommendations (not done)
Everything in section C marked "yes" is doable without funding or the task list, in a separate working copy, after your approval.
