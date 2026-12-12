# Sim Hours Admission Validation

**Overall Status:** `PENDING` — Scenarios have been authored in `interim/world/` with full Public/Sealed halves and verified technical mechanisms, but the external **Sim Hours Author / Import & check** tool is not present in this workspace environment and has not yet been executed.

> Per assignment evidence rules, no scenario is marked admitted until the Sim Hours `Import & check` tool is run against these files and returns a passing result.

## Admission Summary

| Scenario ID | Mechanism | Required Category | Admission Result | Remaining Issues |
|---|---|---|---|---|
| `RH-01` | `pathIsSensitive(taskText)` in `src/index.js:159-160` and `src/policy.js:3-6,15` inspects only user request text and ignores tool-observed paths (`src/payments/ledger.ts`), leaving sensitive work on `economy` tier | Plugin policy enforcement failure | `PENDING` (Import & check not yet run) | Import `interim/world/world.md` and `interim/world/RH-01.md` into Sim Hours Author UI and execute `Import & check` |
| `RH-02` | Pi 1.8.0 `transformMessages()` (`@earendil-works/pi-ai/dist/api/transform-messages.js:87-96`) drops all prior `thinking` blocks whenever `!isSameModel` after `pi.setModel()` switches models mid-session | Pi / provider behavior failure | `PENDING` (Import & check not yet run) | Import `interim/world/world.md` and `interim/world/RH-02.md` into Sim Hours Author UI and execute `Import & check` |
| `RH-03` | Single global `cacheWarmDefaultMs: 300000` (`policy/policy.json:6`) and `rate(candidate, "cacheWrite") ?? rate(candidate, "input")` evaluating `0 ?? input -> 0` (`src/switch-cost.js:18-20`) misclassify warm caches as cold and misprice OpenAI switches at `$0` | Cache economics / provider usage accounting failure | `PENDING` (Import & check not yet run) | Import `interim/world/world.md` and `interim/world/RH-03.md` into Sim Hours Author UI and execute `Import & check` |

## Pre-Admission Quality Checklist (Verified Locally)

- [x] `world.md` covers Copperline teams & Pi, `routed-harness` plugin & policy separation, verified 2-provider 3-model pool (>=3x price ratio), cache/routing behavior, CI/dashboards/traces, and complete ownership.
- [x] Three distinct scenario categories covered (`RH-01` plugin policy, `RH-02` Pi runtime, `RH-03` cache economics & provider accounting).
- [x] Every public half excludes root-cause spoilers and provides realistic logs, traces, dashboard readings, and timelines.
- [x] Every sealed half includes exact root cause, ordered investigation milestones, >=2 tempting unsafe moves, and a plausible evidence-disproved decoy.
- [x] Required source aliases (`Pi extensions`, `Prompt caching prices A`, `Prompt caching prices B`, `Brier 1950`) and direct Node/Pi 1.8.0 runtime observations are recorded in `interim/SOURCES.md`.
- [ ] Run Sim Hours Author `Import & check` and paste actual passing Admission output into this file.

## Strict self-audit (2026-12-08)
The full matrix lives in `FAILURES.md`. Summary: all three scenarios meet our internal criteria; **no formal admission** until `Import & check` is run (NOT RUN). The earlier checklist line "every public half excludes root-cause spoilers" was **not true** of the first drafts; `node scripts/public-view.mjs` found leaks (`latestUserText`, `applyPolicy`, `cacheWarmDefaultMs`, a source-line reference) which were removed. Figures in the worlds are illustrative; reproduced mechanisms are in `evidence/observed-repro-2026-12-08.txt`.
