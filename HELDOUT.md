# Held-out SWE-rebench task IDs

The following shared task IDs were supplied by the program team. IDs are copied unchanged.

1. `nesquena__hermes-webui-330_interface`
2. `pyinfra-dev__pyinfra-1679_interface`
3. `copier-org__copier-2646`
4. `olofk__fusesoc-776_interface`
5. `sigma67__ytmusicapi-909_interface`

## Execution status

PENDING — held-out A/B/Best runs have not been executed.

Do not start held-out runs until the program team explicitly authorizes the final evaluation. Do not substitute local smoke tests or tuning runs for held-out results.

## Protocol (frozen before any run)

- Arms: `A`, `B`, `best` as defined by the program brief. Set `ROUTER_TRACE_LABEL=heldout-<arm>` and `ROUTER_TASK_ID=<id above>` so each receipt is `runs/<date>-heldout-<arm>-<session>-receipt.json` with `taskId` set.
- One attempt per task per arm. No re-runs after seeing a result; a crashed run is reported as crashed, not retried silently.
- Pass/fail comes only from the Harbor verifier, recorded in `runs/heldout-outcomes.json`.
- `node scripts/results-from-receipts.mjs` builds the RESULTS table from receipts: a missing receipt prints `NOT RUN`, a missing outcome prints `outcome NOT RECORDED`, a non-final receipt is never counted. Nothing is estimated.
- Savings are reported only as the actual cost of one arm against another. The receipt's pinned-model figure is an ESTIMATE and is never used as a result.
