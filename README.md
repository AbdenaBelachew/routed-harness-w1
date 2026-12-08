# The Routed Harness

A Pi extension for cache-aware model routing with a separate, readable policy.

## Current status

Implemented (policy v0.2.0): rules + optional LLM engine (with rules fallback), independent fail-closed policy, cache-aware switch-cost estimator, JSONL decision traces, end-of-task receipt, `/route` command, hardened Docker runner. See `KNOWN_GAPS.md` for what is **not** done or verified (notably: no Harbor run, no held-out results, sub-task child execution not implemented, Admission not run).
- Pi: `@earendil-works/pi-coding-agent@1.8.0` (pinned). Harbor: `0.28.0`.
- Models: `openai/gpt-5-mini` (economy), `anthropic/claude-sonnet-4-6` (standard), `anthropic/claude-opus-4-6` (frontier); prices in POLICY.md.

## Install for local extension development

```bash
npm install
```

For a safe smoke test, run Pi only inside the dedicated container described in `docker/`.
Do not run this extension on a host containing personal credentials. Pi extensions inherit Pi's OS permissions.

## Configure

Set provider keys as environment variables (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`; see `.env.example`; `.env` is git-ignored). Models, prices and cache semantics live in `policy/policy.json`; verify against Pi's catalog with `node scripts/catalog.mjs anthropic "sonnet|opus"`. Optional LLM engine: `ROUTER_ENGINE=llm` + `ROUTER_LLM_*` (failures fall back to the rules engine).

## Run with Pi (inside the container for untrusted use)

```bash
pi -e ./src/index.js --model anthropic/claude-sonnet-4-6        # interactive
ROUTER_TRACE_LABEL=best pi -e ./src/index.js -p "task text"      # traces/<date>-best.jsonl, runs/<date>-best-receipt.json
```

## Docker

```bash
docker compose -f docker/compose.yaml build
docker compose -f docker/compose.yaml run --rm routed-harness      # runs the test suite in the isolated image
docker compose -f docker/compose.yaml down                          # stop/clean
```
Non-root (uid 10001), read-only rootfs, all capabilities dropped, no-new-privileges, no source/home/docker-socket mounts; only `traces/` and `runs/` are writable. Pass only the one key you need via your shell environment.

## Commands in Pi

`/route` (status) · `/route on` · `/route off` (stay on current model) · `/route pin <provider/model>` · `/route unpin` · `/route explain` (why, policy rule, stay-vs-switch estimate) · `/route history`.

## Tests

`npm test` (unit + mocked-Pi integration) and `npm run check`. `npm run docker:test` runs them in the container. Mocked-Pi tests are **not** a live Pi run.

## Troubleshooting
- "no credits"/401 from a provider: trace shows `stopReason: error`; the call is excluded from receipt totals.
- Model issues at startup: run `/route status`; the extension compares your policy models with Pi's registry and catalog prices.

## Tests (details)

```bash
npm test
npm run check
```

## Evidence discipline

- `HELDOUT.md` stays pending until the program team supplies the shared task IDs. Copy them unchanged.
- `RESULTS.md` must contain only A, B and Best runs on those IDs.
- Never invent pass rates, costs, cache hit rates, latency, switches, or Admission outcomes.
- Every known limitation belongs in `KNOWN_GAPS.md`.
