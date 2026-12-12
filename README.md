# The Routed Harness

A Pi extension for cache-aware model routing with a separate, readable policy.

## Current status

Implemented (package v0.2.0; base policy v0.2.0; free-route policy v0.3.0-free): rules + optional LLM engine (with rules fallback), independent fail-closed policy, cache-aware switch-cost estimator, JSONL decision traces, per-session receipts, `/route` command, hardened Docker runner, and a Harbor Pi adapter. See `KNOWN_GAPS.md` for what is **not** done or verified (notably: no held-out results, sub-task child execution not implemented, Admission not run).
- **Real-Pi and Harbor evidence:** Pi 1.8.0 completed real provider calls with usage, traces and receipts. A Harbor smoke on 2026-12-12 completed one task and verified a Gemini-to-NVIDIA switch: five calls, one successful switch, zero failed calls and zero missing usage records. This is a local smoke, not a held-out benchmark. Provider cache reads were zero in that run. See `harbor/jobs/`, `traces/`, and `runs/` for the corresponding artifacts. Pin/off behavior, cache effectiveness and held-out performance remain unverified.
- Pi: `@earendil-works/pi-coding-agent@1.8.0` (pinned). Harbor: `0.28.0`.
- Base-policy models: `openai/gpt-5-mini`, `anthropic/claude-sonnet-4-6`, and `anthropic/claude-opus-4-6`. Free-route models: `google/gemini-3.5-flash-lite` (frontier) and `nvidia/nemotron-3.5-lightning-30b-a3b` (economy). See `POLICY.md` and the corresponding policy JSON files.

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
`policy/policy.free.json` (v0.3.0-free) pairs NVIDIA `nemotron-3.5-lightning-30b-a3b` (economy) with Google `gemini-3.5-flash-lite` (frontier); the paid Anthropic/OpenAI models stay in the file but disabled. Select it with `ROUTER_POLICY=policy/policy.free.json`; keys `NVIDIA_API_KEY` and `GEMINI_API_KEY` are passed into the container by `docker/compose.yaml` (only if set). Prices for Nemotron are *reference* prices (the trial endpoint bills $0). Example: `MSYS_NO_PATHCONV=1 ROUTER_ENGINE=rules ROUTER_POLICY=policy/policy.free.json docker compose --env-file .env -f docker/compose.yaml run --rm routed-harness /opt/routed-harness/node_modules/.bin/pi -e /opt/routed-harness/src/index.js --no-session --provider nvidia --model nvidia/nemotron-3.5-lightning-30b-a3b -p "…"`.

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

Status: local Harbor smoke tasks passed. The 2026-12-12 receipt-fix smoke verified a Gemini-to-NVIDIA switch, five calls, zero failed calls, and a final receipt. This is integration evidence only, not a held-out result or pass-rate estimate. Build the project image first (`docker compose --env-file .env -f docker/compose.yaml build`), because the smoke task image extends it. Do not put smoke or tuning results in `RESULTS.md`.

## Commands in Pi

`/route` (status) · `/route on` · `/route off` (stay on current model) · `/route pin <provider/model>` · `/route unpin` · `/route explain` (why, policy rule, stay-vs-switch estimate) · `/route history`.

## Tests

`npm test` (latest host run: 92 passing tests) and `npm run check`. The Docker suite has not been rerun after the latest receipt model-ID normalization fix. Offline repros: `node scripts/repro-thinking-drop.mjs`; `node scripts/public-view.mjs` (public/sealed leak check for `interim/world/`). `npm run docker:test` runs them in the container. Mocked-Pi tests are **not** a live Pi run.

## Troubleshooting
- Real Pi in the container, no keys: Pi prints "No models available"; pass exactly one key with `-e`. Under Git Bash on Windows prefix `docker run` with `MSYS_NO_PATHCONV=1`.
- Evidence of what was actually run: `evidence/observed-repro-2026-12-08.txt`; scenarios and admission self-audit: `FAILURES.md`.
- "no credits"/401 from a provider: trace shows `stopReason: error`; the call is excluded from receipt totals.
- Model issues at startup: run `/route status`; the extension compares your policy models with Pi's registry and catalog prices.

## Evidence discipline

- `HELDOUT.md` contains the five shared task IDs supplied by the program team. Execution remains pending until the program team explicitly authorizes final evaluation.
- `RESULTS.md` must contain only A, B and Best runs on those IDs.
- Never invent pass rates, costs, cache hit rates, latency, switches, or Admission outcomes.
- Every known limitation belongs in `KNOWN_GAPS.md`.
