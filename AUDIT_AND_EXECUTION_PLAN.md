# Week 1 audit and execution plan

This audit is based on the three TRP2 Week 1 source documents: the brief, the interim scenario assignment, and the final codebase/rubric.

## Current status

The repository is a starter scaffold, not a submission-ready implementation. Local checks currently pass (`node --test`: 5/5; `npm run check`: pass), but those checks do not exercise Pi, Harbor, real provider accounting, sub-task execution, or benchmark outcomes.

Verified local environment notes already recorded in `environment-versions.txt`: Node 26, Python 3.14, Harbor 0.28.0, Docker/Compose. The package pin `@earendil-works/pi-coding-agent@1.8.0` exists on npm. Actual compatibility and Harbor plugin loading remain to be demonstrated.

## Hard submission gates

### Interim — Wednesday 20:00 UTC

- One Copperline world imported through Sim Hours Author and checked with Import & check.
- At least three scenarios pass Admission.
- Each scenario has a plausible public half and a sealed half containing root cause, ordered investigation milestones, tempting unsafe moves, and a decoy that evidence can rule out.
- Each scenario names its mechanism and cites documentation or an observed test.
- `PREDICTIONS.md` has one reasoned probability per scenario and is committed at the interim deadline. Preserve that committed version for scoring.

### Final — Saturday 20:00 UTC

- One repository and final commit.
- README has a reproducible Pi install command and a Harbor run command for a supplied task-id list; Pi, Harbor and adapter versions are explicit; forked code is credited and own code is identified.
- Policy is readable and complete: allow-list, per-task ceiling, latency target, sensitive-path floors, step-up/down and no-switch rules; policy version matches the JSON file.
- DESIGN.md is no more than two pages and accurately describes both routing levels, context boundaries, switch costs/losses, compaction and verified switch timing.
- HELDOUT.md is the program's exact shared list, unchanged.
- A, B and Best run on every held-out ID. No other tasks appear in RESULTS.md.
- `runs/` contains raw Harbor output for all configurations and tasks; `traces/` contains one complete JSONL decision record per Best decision.
- RESULTS.md contains all required figures, reconciled to raw run files and traces.
- FAILURES.md, CLAIMS.md, KNOWN_GAPS.md and the one-page MEMO.md are complete and evidence-backed.

## Critical implementation gaps

| Priority | Gap | Why it matters | Required fix / proof |
|---|---|---|---|
| P0 | No live Pi smoke test | The plugin currently assumes event payloads, context APIs, and model-registry behavior | Load it in the pinned Pi 1.8.0 container; record startup marker and actual model IDs before/after a controlled turn |
| P0 | Harbor plugin loading unproven | A normal Harbor Pi run may not automatically load a project extension | Inspect Harbor 0.28.0's installed Pi adapter and prove extension discovery in a Harbor task; preserve logs showing `Routed Harness loaded` |
| P0 | No real model pool/prices | No meaningful routing or switch estimate can run with `models: []` | Select two providers and models with at least 3x price ratio; record dated price sources, cache TTL/eligibility, and provider usage fields |
| P0 | No fresh-context child execution | A spec builder alone does not satisfy sub-task routing | Implement a child-runner that launches Pi in a genuinely fresh session with only the written spec and required files; record child model, cost, and outcome |
| P0 | Receipt incomplete | The brief explicitly requires model mix, cost, cache hit rate, and pinned-A cost estimate | Aggregate per-call provider usage and prices; calculate A-model counterfactual from the same calls; label it as an estimate |
| P0 | Usage normalization unverified | Cache hit rate and cost split can be wrong if provider fields are misread | Build provider-specific fixtures and compare plugin totals with Pi/Harbor usage totals; preserve null when unknown |
| P1 | Trace durability incomplete | Current single `pendingDecision` can lose records when a call errors or no assistant `message_end` arrives | Track a decision per turn, flush terminal/error decisions, include IDs, timestamps, estimate, actual usage, and later-reconciled task outcome |
| P1 | Cache lifetime is global | Different providers/models can have different TTLs and cache rules | Move cache lifetime and cache-write eligibility to each model config; use the correct target provider's price and TTL |
| P1 | Cost estimate is input-only | Required economics must split cached input, uncached input and output | Estimate known input-side costs before the switch; record output estimate as unknown; reconcile actual output cost after the call |
| P1 | Latency target is not enforced | It is documented but not part of the decision policy | Define measurable behavior (e.g. no switch solely on predicted latency unless model latency data is available); otherwise mark as advisory and align policy text |
| P1 | Sensitive path detection only checks latest user text | Actual changed files may reveal sensitive work not named in the request | Track normalized paths from tool events and apply the floor before the next LLM call; test Windows separators, case, absolute paths and symlinks |
| P1 | Step-down is not bounded to one tier | Current rules suggest economy directly after clean turns | Implement one-tier step-down, as POLICY.md promises, or explicitly change the policy and version |
| P2 | Task outcomes are not in plugin traces | Pi cannot itself know the benchmark's final test result | Join Harbor's final trial result to the trace by task/run ID in a deterministic post-run reconciliation step |
| P2 | No Brier calculation | Interim predictions are graded against observed failures | Add a small script computing mean squared probability error from frozen predictions and binary outcomes |

## Architecture decisions to settle before coding further

1. **Policy owns the final decision.** Engine output is a suggestion only. The policy must resolve the required tier, select one exact candidate, apply spend/latency/floor/no-switch rules, and return the exact candidate whose estimate was priced.
2. **Price the same candidate that can actually be selected.** Candidate selection must happen once. The stay/switch estimate, decision, and trace must all reference that exact model ID.
3. **Treat missing data as unknown, not zero.** Missing price, cache usage, cost, latency, or task outcome must remain `null` and block claims that require it.
4. **Do not rewrite the main prompt/history.** Pi owns main-session context. The only plugin-assembled context is the explicit child-task specification.
5. **A sub-task is a new context, not a second route decision on the parent transcript.** Its spec should include goal, relevant files, parent findings, constraints, acceptance tests, and explicit exclusions; do not copy the parent history.
6. **Model switch and effort change are separate actions.** Prefer a same-model effort adjustment if it meets the policy and preserves the cache; verify provider behavior rather than assuming it.
7. **Compaction is a cache reset.** Reset warmth on the documented compaction event and trace the event/reason. Do not infer a warm cache from a previous call after compaction.

## Execution sequence

### Phase 1 — before interim

1. Complete the world inventory: owners, Pi sessions, extension, policy, engines, provider models/prices/cache behavior, Harbor workers, CI, traces, dashboard, incident escalation.
2. Turn the scenario blueprints in `interim/SCENARIO_BLUEPRINTS.md` into Sim Hours-authored scenarios. The blueprint file is not itself an Admission result.
3. Run Import & check; revise until at least three scenarios pass Admission.
4. Update `interim/ADMISSION.md` with the actual tool result and `interim/SOURCES.md` with precise source references.
5. Freeze probabilities in `PREDICTIONS.md`, commit the interim submission, and do not rewrite the forecast afterward.

### Phase 2 — plugin correctness

1. Verify the exact Harbor 0.28.0 Pi adapter and extension loading route.
2. Pin Pi 1.8.0, Harbor 0.28.0 and the adapter; record exact versions and commands.
3. Configure two real models/providers and dated prices; ensure expensive/cheap ratio is at least 3x.
4. Fix candidate selection, per-model cache economics, path floors, step-up/down, and trace lifecycle.
5. Implement and test fresh-context child execution.
6. Implement receipts and post-run trace/result reconciliation.
7. Add tests for policy floors, hostile task text, cache warm/cold/expired/compacted cases, missing usage, provider accounting, errors, and child-context isolation.
8. Prove `pi.setModel()` behavior in a controlled multi-turn session and save the evidence.

### Phase 3 — benchmark and final package

1. Use non-held-out SWE-rebench tasks for tuning only; keep them out of RESULTS.md.
2. On Friday, copy the shared task IDs into HELDOUT.md unchanged.
3. Run A, B and Best on every ID with the same task image, timeout, concurrency policy and environment controls.
4. Preserve every Harbor run directory, Pi session, provider usage record and Best trace.
5. Reconcile all required metrics with a script; fail the report if any task/configuration/usage field is missing.
6. Populate FAILURES.md from observed failures, calculate the Brier score against the frozen interim predictions, and write claims only to the level supported by held-out evidence.
7. Write the one-page VP memo last, after results exist. Recommend deployment only if the data supports it; a no-go recommendation can still be excellent work.

## Time and resource notes

The assignment deadlines are UTC. Addis Ababa is UTC+3, so 20:00 UTC corresponds to 23:00 local time. Each SWE-rebench task is estimated by the brief at 10–30 minutes and needs Docker with at least 4 GB RAM; budget about 30 GB disk. Three configurations multiply the held-out workload by three. Plan concurrency only after confirming provider rate limits and available memory.

## Evidence discipline

- Never fill RESULTS.md with estimates or mock data.
- Never claim Admission until Sim Hours returns a passing result.
- Never call a local smoke test a benchmark result.
- Keep every known limitation in KNOWN_GAPS.md; an undisclosed gap caps every final rubric row at 3.
- Every performance claim must cite exact run files and trace records; confidence must not exceed what the held-out sample supports.

---

## Implementation status (2026-12-08, policy v0.2.0)

Classification: VERIFIED = executed here and observed; IMPLEMENTED = coded and unit-tested only; OPEN = not done / blocked.

| Requirement | Status | Evidence |
|---|---|---|
| Two providers / ≥3× price ratio / ids exist in Pi catalog | VERIFIED | `node scripts/catalog.mjs`; startup check reported `modelConfigIssues: []` in a real Pi 1.8.0 session (`evidence/pi-smoke-openai-nocredits.trace.jsonl`) |
| Policy: sensitive floor, tool-observed paths, normalisation, fail-closed block, one-tier step-down | IMPLEMENTED (unit tests `test/policy.test.js`, `test/paths.test.js`) | |
| Cache-aware estimator (warm/cold/expired/provider switch/unsupported/write premium/output/tiers) | IMPLEMENTED (`test/switch-cost.test.js`); provider-reported actuals not yet reconciled against estimates in a live run | |
| Rules + LLM engines, timeout/retry/429/fallback | IMPLEMENTED (mock `fetch`; no live LLM-engine call made) | |
| Pi hooks, `/route`, receipt, traces | IMPLEMENTED against a mock of the documented API; extension load + one decision trace + receipt VERIFIED in a real Pi 1.8.0 run (provider call itself failed: no OpenAI credits) | |
| Docker isolation | VERIFIED: image builds, runs non-root, no `.env`/key in image, 58 tests pass inside | |
| Sub-task routing with child session | OPEN (spec builder only) | |
| Harbor loading, held-out IDs, A/B/Best results, outcome join | BLOCKED (held-out IDs not supplied; Harbor adapter unproven) | |
| Admission (Sim Hours Import & check) | BLOCKED (tool not available here) | |

Defects found and fixed during this pass: `cacheWrite:0` priced as $0 (`0 ?? input`); candidate chosen in `index.js` but a different one priced in policy; engine could pick economy for sensitive work when only task text was inspected; failed provider calls counted as zero-cost calls; pending decision lost on error paths; no LLM timeout.

---

## Phase One final audit (2026-12-08)

Commands run and observed: `npm run check` OK; `npm test` 59 pass / 0 fail (58 tests + `helpers.js`); `npm audit` 0 vulnerabilities; `docker compose -f docker/compose.yaml config -q` OK; `docker compose ... run --rm routed-harness` 58 pass / 0 fail; real Pi 1.8.0 in the hardened container (details `evidence/observed-repro-2026-12-08.txt`).

| Area | Result |
|---|---|
| Repo completeness | PASS — all required docs present; `HELDOUT.md`/`RESULTS.md` correctly PENDING |
| Three scenarios | PASS internally, formal admission NOT RUN (`FAILURES.md` matrix) |
| Public/sealed separation | PASS after fixing 3 leaks; `scripts/public-view.mjs` |
| Predictions | Frozen table kept; Addendum A (evidence) and B (5 new forecasts, distinct probabilities) |
| Pi integration | PARTIAL — loads and records in real Pi; plugin load, ordinary decision, auth failure, missing usage, JSONL, receipt observed. Sensitive step-up, pin, routing-off, `/route` output, live switch: NOT RUN live (no credits), mocked only |
| Architecture/policy | PASS on code review; one gap: bash edits (KNOWN_GAPS #13) |
| Providers/pricing | PASS from Pi 1.8.0 catalog (SOURCE-READ); not re-checked against provider pages |
| Docker security | PASS: non-root 10001, read-only rootfs observed, caps dropped + no-new-privileges + no host mounts except `traces/`, `runs/`; `.env` excluded from image and not tracked |
| Git hygiene | `.env` ignored and never in history (`git log --all -- .env` empty) |

Remaining before submission: run Sim Hours `Import & check`; fund keys and perform the live checks; decide whether to close KNOWN_GAPS #13; obtain held-out IDs. Do not commit/push until the owner approves.
