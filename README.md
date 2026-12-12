# The Routed Harness

A [Pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) extension for cache-aware, policy-governed model routing. This repository contains **only the extension and the files around it**. Pi itself is an external dependency and none of its source is included.

## 1. Overview and purpose

Pi runs a coding agent against one model at a time. The Routed Harness lets Pi switch between a *frontier* and an *economy* model during a session when that is worth it. It takes into account the estimated cost of losing the provider's prompt cache, and it enforces a separate, human-readable policy that decides which switches are allowed.

Package `routed-harness` v0.2.0. The base policy is v0.2.2 and the free-route policy is v0.3.2-free.

## 2. Architecture

| Path | Role |
|---|---|
| `src/index.js` | Extension entry point. Registers Pi event handlers and the `/route` command. |
| `src/router.js` | Combines an engine suggestion with the policy into a decision. |
| `src/engines/` | Decision engines: `rules.js` (deterministic), `llm.js` (optional hosted engine), `fallback.js` (LLM, falling back to rules on failure), `interface.js` (suggestion validation). |
| `src/policy.js` | Independent, fail-closed policy gate. |
| `src/switch-cost.js` | Cache-aware stay-vs-switch cost estimator. |
| `src/paths.js` | Sensitive-path detection. |
| `src/trace.js`, `src/receipt.js` | JSONL decision traces and per-session receipts. |
| `src/subtask-spec.js`, `src/subtask.js` | Sub-task spec builder and fresh-context sub-task router/runner (`/route subtask`). |
| `policy/policy.json`, `policy/policy.free.json` | Models, prices and cache semantics, kept apart from code. |
| `test/` | `node --test` suite. |
| `scripts/` | `catalog.mjs`, `repro-thinking-drop.mjs`, `switch-example.mjs`, `brier.mjs`, `results-from-receipts.mjs`. |
| `docker/` | Hardened container used to run tests and Pi. |
| `harbor/` | Harbor adapter (`routed_pi.py`), `job.example.json`, and the `smoke/rh-smoke` task used by the tests. |

Design rationale: `DESIGN.md`, `POLICY.md`.

## 3. How it integrates with Pi

- The extension's default export takes Pi's extension API. It subscribes with `pi.on(...)` to `session_start`, `tool_execution_start`, `tool_call`, `tool_execution_end`, `session_compact`, `turn_start`, `message_end`, `turn_end` and `agent_settled`. It switches models with `pi.setModel` and registers `/route`.
- Pi loads it with `pi -e ./src/index.js`. Nothing under `src/` imports Pi, so the extension uses only Pi's documented extension interface.
- Pi is pinned as a devDependency: `@earendil-works/pi-coding-agent@1.8.0`. It is installed into `node_modules/`, which is git-ignored.
- Two scripts (`scripts/catalog.mjs`, `scripts/repro-thinking-drop.mjs`) only *read* files in the installed `@earendil-works/pi-ai` package to check prices and Pi's thinking-block behaviour. They copy nothing.
- `harbor/routed_pi.py` subclasses **Harbor's** Pi agent, not Pi. It adds `--extension` so Harbor can load this extension.

## 4. Requirements

- Node.js >= 22.19.0 and npm.
- Pi 1.8.0, installed by `npm install` as a devDependency.
- Optional: Docker, for the isolated runner. Harbor 0.28.0 with WSL/Linux and Docker, for the Harbor adapter.
- Provider API keys for live runs only. The tests need none.

## 5. Installation

```bash
npm install
```

Pi extensions inherit Pi's OS permissions. Run live agents inside the container described in `docker/`, not on a host that holds personal credentials.

## 6. Configuration

Copy `.env.example` to `.env`. It is git-ignored. Never commit real keys.

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | Providers used by the base policy. |
| `NVIDIA_API_KEY`, `GEMINI_API_KEY` | Providers used by the free-route policy. |
| `ROUTER_POLICY` | Policy file, e.g. `policy/policy.free.json`. The default is `policy/policy.json`. |
| `ROUTER_ENGINE` | `rules` (default) or `llm`. LLM failures fall back to rules. |
| `ROUTER_LLM_ENDPOINT`, `ROUTER_LLM_API_KEY`, `ROUTER_LLM_MODEL`, `ROUTER_LLM_RPM` | Settings for the optional LLM engine. |
| `ROUTER_TRACE_LABEL`, `ROUTER_TASK_ID` | Label for trace and receipt filenames, and an optional task id. |

Models, prices and cache rules live in `policy/*.json`. Verify them against Pi's catalog with `node scripts/catalog.mjs anthropic "sonnet|opus"`.

## 7. Running

```bash
pi -e ./src/index.js --model anthropic/claude-sonnet-4-6          # interactive
ROUTER_TRACE_LABEL=best pi -e ./src/index.js -p "task text"        # one-shot
ROUTER_POLICY=policy/policy.free.json pi -e ./src/index.js --provider nvidia --model nvidia/nemotron-3.5-lightning-30b-a3b -p "task text"
```

Output: `traces/<date>-<label>.jsonl` (decisions) and `runs/<date>-<label>-<sessionId>-receipt.json` (one receipt per session).

In-session commands: `/route` (status), `/route on`, `/route off`, `/route pin <provider/model>`, `/route unpin`, `/route explain`, `/route history`, `/route subtask <goal> [-- files]`.

Docker and Harbor: see `docker/compose.yaml`, `harbor/job.example.json` (replace `<REPO>`; the bundled task is `harbor/smoke/rh-smoke`). For Harbor, set `skip_install: true`, because the task image must already provide Node and Pi.

## 8. Tests

```bash
npm test          # node --test, no network or keys needed
npm run check     # syntax check of src/
npm run docker:test
```

The last host run passed 124 of 124 tests. Those tests use a mocked Pi; they are **not** a live Pi run. The Docker suite has not been re-run since the last fix.

## 9. Implementation notes

- **Policy and engine are separate.** The engine only *suggests*. `src/policy.js` is independent and fails closed.
- **Cost estimation is cache-aware.** A missing price stays `null`; it is never treated as 0. Failed provider calls are excluded from receipt totals.
- **Sensitive paths** are matched in `src/paths.js`, fed by observed tool paths in `src/index.js`, and enforced as a floor in `src/policy.js`.
- **Traces redact secrets** through `redact()` in `src/trace.js`.

## 10. Limits

The extension has been exercised with a mocked Pi (the test suite) and in local real-Pi and Harbor smoke runs. Those runs are integration checks only. There are no held-out results and no cache-effectiveness claims. Sub-task execution is tested with an injected runner and was run once live as a real child Pi process (`node --env-file=.env scripts/subtask-live.mjs`, `evidence/live/subtask-live.json`).

## 11. Held-out evaluation

`HELDOUT.md` lists the five task IDs. From WSL/Linux with Docker and Harbor 0.28.0: `bash scripts/run-heldout.sh <A|B|Best> <task-id>` runs one cell; `bash scripts/run-heldout-queue.sh` runs every cell sequentially, one attempt each. Raw Harbor output lands in `runs/<arm>/<task>/`, Best traces in `traces/`. `node scripts/results-from-receipts.mjs` builds the RESULTS table from those files only and exits non-zero while any cell is missing.
