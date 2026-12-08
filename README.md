# The Routed Harness

A Pi extension for cache-aware model routing with a separate, readable policy.

## Current status

This repository is an implementation starter, not a completed benchmark submission.
- Harbor: `0.28.0` (installed locally; record verified in `environment-versions.txt`)
- Pi: `@earendil-works/pi-coding-agent@1.8.0` (pinned in `package.json`; confirm Harbor adapter behavior in the container)
- Agent adapter: Harbor's integrated Pi adapter; exact invocation still to be verified.
- Default engine: deterministic rules engine.
- LLM engine: optional OpenAI-compatible decision endpoint; disabled unless configured.

No benchmark results, admission outcomes, held-out IDs, or measured savings are claimed yet.

## Install for local extension development

```bash
npm install
```

For a safe smoke test, run Pi only inside the dedicated container described in `docker/`.
Do not run this extension on a host containing personal credentials. Pi extensions inherit Pi's OS permissions.

## Configure

Edit `policy/policy.json`:
1. Add at least two real, authenticated models from different providers.
2. Add provider prices from the providers' current price sheets. Prices are USD per million tokens.
3. Set cache lifetime and tier values based on provider documentation.
4. Keep sensitive-path floors enabled.

The starter intentionally ships with an empty model pool. It will not silently select an invented model or price.

## Commands in Pi

- `/route` — show current routing state and the latest decision.
- `/route off` — disable automatic routing and keep the current model pinned.
- `/route on` — re-enable automatic routing.
- `/route pin provider/model-id` — disable routing and pin an explicitly configured model.

## Tests

```bash
npm test
npm run check
```

## Evidence discipline

- `HELDOUT.md` stays pending until the program team supplies the shared task IDs. Copy them unchanged.
- `RESULTS.md` must contain only A, B and Best runs on those IDs.
- Never invent pass rates, costs, cache hit rates, latency, switches, or Admission outcomes.
- Every known limitation belongs in `KNOWN_GAPS.md`.
