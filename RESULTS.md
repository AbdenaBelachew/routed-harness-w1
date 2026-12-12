# Results

**INCOMPLETE — no held-out cell has a reportable result.** On 2026-12-12 the queue logged `state=ran` for 6 of 15 cells (A, B, Best on `nesquena__hermes-webui-330_interface` and `pyinfra-dev__pyinfra-1679_interface`; see `runs/queue.log`), but the raw Harbor output of those cells (result.json, verifier reward, receipts) was deleted from the working tree before it was read, so their pass/fail and cost are **unknown, not zero and not estimated**. The queue was then stopped by the operator; `copier-org__copier-2646` B was interrupted mid-run (`runs/_infra-failures/`); the other 8 cells never started. Earlier launch failures are in `runs/_infra-failures/`. Local smoke runs are not substitutes.

Regenerate from receipts with `node scripts/results-from-receipts.mjs` (protocol: `HELDOUT.md`). Task IDs are copied unchanged from `HELDOUT.md`.

| Task | A | B | best |
|---|---|---|---|
| `nesquena__hermes-webui-330_interface` | NOT RUN | NOT RUN | NOT RUN |
| `pyinfra-dev__pyinfra-1679_interface` | NOT RUN | NOT RUN | NOT RUN |
| `copier-org__copier-2646` | NOT RUN | NOT RUN | NOT RUN |
| `olofk__fusesoc-776_interface` | NOT RUN | NOT RUN | NOT RUN |
| `sigma67__ytmusicapi-909_interface` | NOT RUN | NOT RUN | NOT RUN |

Totals, pass rates and savings: not computed (no data).
