# The Routed Harness

A Pi extension for cache-aware model routing with a separate, readable policy.

## Current status

Implemented (policy v0.2.0): rules + optional LLM engine (with rules fallback), independent fail-closed policy, cache-aware switch-cost estimator, JSONL decision traces, end-of-task receipt, `/route` command, hardened Docker runner. See `KNOWN_GAPS.md` for what is **not** done or verified (notably: no Harbor run, no held-out results, sub-task child execution not implemented, Admission not run).
- **Real-Pi evidence (what is and is not shown):** Pi 1.8.0 loaded the extension in the hardened container and produced a routing decision, a JSONL trace and a receipt (`evidence/observed-repro-2026-12-08.txt`). Update 2026-12-11: with the free route, **real model calls completed** (NVIDIA Nemotron) with real usage, traces and receipts (`evidence/live/`). A live switch to Gemini, cache figures and live pin/routing-off are still not demonstrated (no Gemini key).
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

## Free-route policy (no credits needed)
`policy/policy.free.json` (v0.3.0-free) pairs NVIDIA `nemotron-3.5-lightning-30b-a3b` (economy) with Google `gemini-3.8-flash` (frontier); the paid Anthropic/OpenAI models stay in the file but disabled. Select it with `ROUTER_POLICY=policy/policy.free.json`; keys `NVIDIA_API_KEY` and `GEMINI_API_KEY` are passed into the container by `docker/compose.yaml` (only if set). Prices for Nemotron are *reference* prices (the trial endpoint bills $0). Example: `MSYS_NO_PATHCONV=1 ROUTER_ENGINE=rules ROUTER_POLICY=policy/policy.free.json docker compose --env-file .env -f docker/compose.yaml run --rm routed-harness /opt/routed-harness/node_modules/.bin/pi -e /opt/routed-harness/src/index.js --no-session --provider nvidia --model nvidia/nemotron-3.5-lightning-30b-a3b -p "…"`.

## Docker

```bash
docker compose -f docker/compose.yaml build
docker compose -f docker/compose.yaml run --rm routed-harness      # runs the test suite in the isolated image
docker compose -f docker/compose.yaml down                          # stop/clean
```
Non-root (uid 10001), read-only rootfs, all capabilities dropped, no-new-privileges, no source/home/docker-socket mounts; only `traces/` and `runs/` are writable. Pass only the one key you need via your shell environment.

## Harbor integration

Harbor 0.28.0's built-in Pi agent cannot load a project extension. `harbor/routed_pi.py` (`RoutedPi`, a subclass of Harbor's Pi agent) adds `--extension /opt/routed-harness/src/index.js`; the job config mounts `src`, `policy` and `package.json` read-only (never the repo root: it holds `.env`) and `traces`/`runs` writable at `/out`.

1. WSL/Linux with Harbor 0.28.0 and Docker. Put `harbor/` on `PYTHONPATH`. The task image must provide Node and Pi: the job sets agent option `skip_install: true` so Harbor does **not** run its own install (which downloads nvm from GitHub every trial and failed with a GitHub TLS error). The smoke task's `environment/Dockerfile` (`node:22-bookworm-slim` + `npm install -g @earendil-works/pi-coding-agent@1.8.0`, plus an inert `~/.nvm/nvm.sh` because the adapter hard-codes sourcing it) does this; your own task images need the same.
2. Copy `harbor/job.example.json`, replace `<REPO>` with the Linux path (e.g. `/mnt/d/...`), set `tasks` to your task path.
3. Export the provider keys in your shell (never in the file). The config forwards `${GEMINI_API_KEY}` / `${NVIDIA_API_KEY}` templates; Harbor does not forward keys by itself.
4. `harbor run -c <your-config>.json -o <jobs-dir>`
5. Output: `traces/<date>-<label>.jsonl` (decisions) and `runs/<date>-<label>-<sessionId>-receipt.json` (one per session; `final:false` if the agent was killed before it settled). Set `ROUTER_TASK_ID` in agent env to stamp a task id.

Status: the local smoke task passed under Harbor on NVIDIA (`evidence/harbor/`: extension loaded, trace and receipt written, reward 1.0). Build the project image first (`docker compose --env-file .env -f docker/compose.yaml build`), because the smoke task image extends it. **Not verified:** Gemini->NVIDIA switching under Harbor (Gemini free quota exhausted), held-out tasks (IDs not supplied). Do not put smoke or tuning results in `RESULTS.md`.

## Commands in Pi

`/route` (status) · `/route on` · `/route off` (stay on current model) · `/route pin <provider/model>` · `/route unpin` · `/route explain` (why, policy rule, stay-vs-switch estimate) · `/route history`.

## Tests

`npm test` (74 tests in Docker; the host runner prints 75 because it also loads `test/helpers.js`) and `npm run check`. Offline repros: `node scripts/repro-thinking-drop.mjs`; `node scripts/public-view.mjs` (public/sealed leak check for `interim/world/`). `npm run docker:test` runs them in the container. Mocked-Pi tests are **not** a live Pi run.

## Troubleshooting
- Real Pi in the container, no keys: Pi prints "No models available"; pass exactly one key with `-e`. Under Git Bash on Windows prefix `docker run` with `MSYS_NO_PATHCONV=1`.
- Evidence of what was actually run: `evidence/observed-repro-2026-12-08.txt`; scenarios and admission self-audit: `FAILURES.md`.
- "no credits"/401 from a provider: trace shows `stopReason: error`; the call is excluded from receipt totals.
- Model issues at startup: run `/route status`; the extension compares your policy models with Pi's registry and catalog prices.

## Evidence discipline

- `HELDOUT.md` stays pending until the program team supplies the shared task IDs. Copy them unchanged.
- `RESULTS.md` must contain only A, B and Best runs on those IDs.
- Never invent pass rates, costs, cache hit rates, latency, switches, or Admission outcomes.
- Every known limitation belongs in `KNOWN_GAPS.md`.
