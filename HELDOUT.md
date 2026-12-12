# Held-out SWE-rebench task IDs

The following shared task IDs were supplied by the program team. IDs are copied unchanged.

1. `nesquena__hermes-webui-330_interface`
2. `pyinfra-dev__pyinfra-1679_interface`
3. `copier-org__copier-2646`
4. `olofk__fusesoc-776_interface`
5. `sigma67__ytmusicapi-909_interface`

## Execution status

INCOMPLETE — queue stopped 2026-12-12 after 6 of 15 cells were logged as run; their raw output is missing from disk (see RESULTS.md), 9 cells never ran. Held-out Best cells ran policy v0.3.1-free (latency advisory), git afac9d2. Launch attempts on 2026-12-12 ended in environment failures before the agent ran (3 cells, 5 attempts; Docker image fetch timeout and an IPv6 `auth.docker.io` route failure from WSL), kept in `runs/_infra-failures/`. Queue driver: `scripts/run-heldout-queue.sh`.

Do not start held-out runs until the program team explicitly authorizes the final evaluation. Do not substitute local smoke tests or tuning runs for held-out results.

## Protocol (frozen before any run)

- Arms: `A`, `B`, `best` as defined by the program brief. Set `ROUTER_TRACE_LABEL=heldout-<arm>` and `ROUTER_TASK_ID=<id above>` so each receipt is `runs/<date>-heldout-<arm>-<session>-receipt.json` with `taskId` set.
- One attempt per task per arm (see the amendment below for environment-start failures). No re-runs after seeing a result; a crashed run is reported as crashed, not retried silently.
- Pass/fail comes only from the Harbor verifier, recorded in `runs/heldout-outcomes.json`.
- `node scripts/results-from-receipts.mjs` builds the RESULTS table from receipts: a missing receipt prints `NOT RUN`, a missing outcome prints `outcome NOT RECORDED`, a non-final receipt is never counted. Nothing is estimated.
- Savings are reported only as the actual cost of one arm against another. The receipt's pinned-model figure is an ESTIMATE and is never used as a result.

## Protocol amendment (2026-12-12, after the first launch, before any result)

The first attempt at `B / copier-org__copier-2646` ended with Harbor `EnvironmentStartTimeoutError` after 1800 s: the task image never finished starting, so the agent never executed and no model call was made. That is an infrastructure failure, not a result. It is kept as evidence in `runs/_infra-failures/B__copier-org__copier-2646__attempt1/` and the cell is re-attempted once. The rule is: **a re-attempt is allowed only when the agent did not start (environment build/start error); any run in which the agent executed is final, whatever its outcome.** `runs/_infra-failures/` is never read by `scripts/results-from-receipts.mjs`.

## Provenance

The list above matches, ID for ID and in order, the program team's "held-out tasks for the Week 1 Final" announcement (five SWE-rebench leaderboard tasks on Harbor, dataset `swe-rebench/swe-rebench-leaderboard`; each ID is linked on `hub.harborframework.com/tasks/swe-rebench/<id>`). Re-checked against the announcement on 2026-12-12 while the runs were in progress.
