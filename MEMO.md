# Memo to Copperline's VP of Engineering

**Recommendation: do not roll out automatic routing yet. Run a gated pilot, with sensitive-path work pinned to the frontier model, and decide on the held-out A/B/Best numbers.** We cannot recommend it on savings, because we have none: `RESULTS.md` is PENDING (no valid held-out cell; the launch attempts failed in Docker image setup before the agent ran), so there is no measured saving and no measured quality difference. Anything that sounds like a saving below is a design argument, not a result.

## Why a pilot is reasonable
- **The economics favour switching rarely, not often.** A switch pays a cold-cache write on the new model. In our worked case (`DESIGN.md`) a 20k-token session costs $0.030 to stay on a warm Opus versus $0.087 to move to Sonnet, and at 150k tokens $0.095 versus $0.575. The router only switches when the next call is cheaper, so expect modest savings concentrated in long idle gaps and cheap sub-tasks. Prices are configured catalog rates, not billed amounts.
- **Fresh-context sub-tasks are the cleanest saving.** A scoped child task runs on the cheapest eligible model with no cache to lose and no conversation history carried over (tested with mocked runs; a live child run is not yet recorded).
- **Quality risk is real and untested at scale.** Pi drops the old model's thinking blocks on a model change, and in one live run a cross-provider switch mid tool-use failed (Gemini HTTP 400, missing `thought_signature`). The Gemini-to-NVIDIA direction completed in a smoke run. We have not measured a pass-rate difference.

## What engineers see
A one-line "Routed Harness loaded" notice, then `/route` (status), `/route explain` (why the last decision was made: engine advice, policy rule, estimated stay-vs-switch cost marked as an estimate), `/route history`, and a per-session receipt with actual tokens and cost by model. Blocked sensitive edits show a message instead of failing silently.

## How to turn it off
`/route off` stops all automatic switching for the session; `/route pin <provider/model>` fixes a model; or don't load the extension (`pi` without `-e`). Nothing is rewritten in Pi's conversation, so disabling leaves no residue.

## Safeguards and their limits
`payments/`, `auth/` and `security/` force the frontier model; the policy, not the model's advice, has the final say, and it fails closed (blocks the edit) if the floor model is unavailable or over budget. Limits: the shell-command guard is a heuristic and can be bypassed (observed once before it was added); 100 unit tests pass but they use a mocked Pi; cache savings in real runs are unproven (one provider reported zero cache reads where we predicted warm).

## What would change this recommendation
Held-out A/B/Best results on the five tasks in `HELDOUT.md`, a live sub-task run, and a rerun of the Docker suite. If the routed pass rate is not within noise of the pinned model, or actual cost is not lower, do not adopt. Forecast track record so far: Brier 0.156 on 5 resolved predictions (`PREDICTIONS.md`), too few to trust.
