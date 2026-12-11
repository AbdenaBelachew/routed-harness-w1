# Category scorecard (estimates, not platform scores)

Scores are my estimates from repo evidence only. Ranges are shown where the evidence does not pin a single value. No grader feedback was available.

| Category | Weight | Low | High | Pts low | Pts high | Main evidence | Single biggest missing item |
|---|---:|---:|---:|---:|---:|---|---|
| Switch economics | 15 | 2 | 3 | 6.0 | 9.0 | `src/switch-cost.js`, SOURCES s4-5 | measured saving / one completed live switch |
| Policy and engines | 15 | 3 | 4 | 9.0 | 12.0 | `src/policy.js`, 64 tests, live floor block | model-unavailable path; strict policy schema |
| Context integrity | 10 | 2 | 2 | 4.0 | 4.0 | thinking-drop repro, Gemini 400 | cross-provider switch guard |
| Results integrity | 25 | 1 | 2 | 5.0 | 10.0 | RESULTS/HELDOUT pending | held-out A/B/Best + outcome join |
| Calibrated claims | 25 | 3 | 4 | 15.0 | 20.0 | CLAIMS statuses, frozen PREDICTIONS | stale statements; Brier table |
| Explanation | 10 | 3 | 4 | 6.0 | 8.0 | repro scripts, DESIGN, traces | consistency; per-scenario chains |
| **Total** | 100 | | | **45.0** | **63.0** | | |

Reference only: reported grade 60/100 (from you; breakdown unseen).

## Where the next points are (upper bound if the gap were closed)
| Category | Headroom from high estimate | Cost to close |
|---|---:|---|
| Results integrity | up to 15 pts (5 -> 3-5) | needs task list, funded key, days |
| Calibrated claims | up to 5 pts | hours, free |
| Switch economics | up to 6 pts | one funded run + estimator fixes |
| Policy and engines | up to 3 pts | a day, free |
| Context integrity | up to 6 pts | a day + live run |
| Explanation | up to 2 pts | hours, free |
