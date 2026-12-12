# Copperline Agent Platform — Operational World Definition

**Organization:** Copperline (Toronto, Canada — payments infrastructure)  
**Engineering Headcount:** ~220 engineers  
**Standardized Coding Harness:** Pi (`@earendil-works/pi-coding-agent@1.8.0`) running inside isolated Harbor (`0.28.0`) Docker containers (`node:26-bookworm-slim`)  
**Routing Plugin:** `routed-harness` (`v0.1.0`, internal Pi extension in `src/index.js`)  
**Last Updated:** 2026-12-08  

> **Scope note:** Copperline is the fictional operational world defined for the TRP2 Week 1 Interim assignment (*A World Where Routing Fails*). All implementation details of `routed-harness` and `@earendil-works/pi-coding-agent@1.8.0` below are grounded in the repository source files and installed Pi 1.8.0 runtime; provider pricing and cache mechanics are sourced from Anthropic and OpenAI documentation (`Prompt caching prices A`, `Prompt caching prices B`); unverified assumptions are explicitly labeled.

---

## A. Engineering Teams and Pi

### Teams and Typical Workload
Copperline's ~220 engineers are organized across five product and platform groups:
- **Payments Core (~65 engineers):** Settlement, double-entry ledgering, payout reconciliation, idempotency, FX rounding (`src/payments/`).
- **Auth & Identity (~35 engineers):** OAuth2/JWT token issuance, session revocation, merchant RBAC (`src/auth/`).
- **Risk & Security (~25 engineers):** Webhook signature validation, KMS key rotation, fraud rules (`src/security/`).
- **Merchant API & Integrations (~60 engineers):** REST/GraphQL merchant endpoints, webhook retries, SDKs (`src/api/`, `src/webhooks/`).
- **Platform & Developer Productivity (~35 engineers):** Internal Pi distribution, `routed-harness` plugin, Harbor evaluation infrastructure, CI/CD, observability.

Engineers use Pi for multi-turn repository tasks: diagnosing test failures, refactoring services, writing integration tests, investigating settlement/reconciliation bugs, and running benchmark evaluations on SWE-rebench tasks inside Harbor containers.

### Session Lifecycle and Plugin Integration
Engineers launch Pi either interactively inside a dev container or non-interactively via Harbor (`0.28.0` integrated `pi` agent adapter). At startup:
1. Pi loads `routed-harness` (`src/index.js`) and emits `session_start`, displaying `"Routed Harness loaded (policy v0.1.0)"` via `ctx.ui.notify()`.
2. On each agent turn, Pi emits `turn_start` before constructing the outgoing model request (`node_modules/@earendil-works/pi-coding-agent/dist/core/agent-session.js:982-989`, `extensions.md:340-350`).
3. Inside `turn_start` (`src/index.js:133-213`), `routed-harness` reads `ctx.getContextUsage()`, gathers run signals (`recentToolFailure`, `repeatedFileEdits`, `noProgressTurns`, `cleanTurns`), queries the configured decision engine, runs `estimateNextCall()` and `applyPolicy()`, and — if `decision.action === "switch"` — calls `await pi.setModel(runtimeModel)`.
4. Pi executes the model request pipeline (`context` -> `context_with_system` -> `before_provider_headers` -> `before_provider_request` -> `after_provider_response` -> `message_start/update/end`), then executes any tool calls (`tool_execution_start` -> `tool_call` -> `tool_result` -> `tool_execution_end`), then `turn_end`, and finally `agent_end` -> `agent_settled`.

### What Happens When a Model Changes
Verified directly in `@earendil-works/pi-coding-agent@1.8.0` (`agent-session.js:505-530, 611-637, 2149-2166`, `agent-loop.js:97-146`):
- `pi.setModel(model)` checks provider authentication (`modelRuntime.checkAuth(model.provider)`), sets `this.agent.state.model = model`, appends a `model_change` entry to the session transcript (`sessionManager.appendModelChange`), clamps `thinkingLevel` to the new model's capabilities (`_getThinkingLevelForModelSwitch`), emits `model_select`, and returns `true` (or `false` if auth is missing).
- Because `AgentSession.prepareRequest` reads `this.agent.state.model` directly before streaming (`agent-session.js:521, 527`), calling `pi.setModel()` inside `turn_start` takes effect on the **current turn's outgoing LLM request** (verified via live `AgentSession` + `fauxProvider` test on Pi 1.8.0).
- When building the outgoing provider payload, every Pi provider serializer (`anthropic-messages.js:991`, `openai-responses-shared.js:128`, `openai-completions.js:836`) calls `transformMessages(context.messages, model, normalizeToolCallId)` (`node_modules/@earendil-works/pi-ai/dist/api/transform-messages.js:63-137`).
- `transformMessages` evaluates `isSameModel = (assistantMsg.provider === model.provider && assistantMsg.api === model.api && assistantMsg.model === model.id)` and **drops (`return []`) all `type: "thinking"` blocks** whenever `!isSameModel` (lines 91-96).

### Engineer Visibility and Controls
Engineers can inspect and control routing via:
- `/route` — shows `Routing: ON/OFF | model: <provider/id> | engine: <rules|llm> | last: <action> (<rule>) | switches: <count>` (`src/index.js:107-111`).
- `/route off` — disables automatic routing and pins the current active model (`src/index.js:73-78`).
- `/route on` — re-enables automatic routing and clears any pin (`src/index.js:79-84`).
- `/route pin <provider/model-id>` — validates allow-list membership, verifies Pi registry and auth, calls `pi.setModel()`, and disables automatic routing (`src/index.js:85-106`).
- Post-task receipt written on `agent_settled` to `runs/YYYY-MM-DD-receipt.json` (`src/index.js:246-263`) and per-decision JSONL traces written to `traces/YYYY-MM-DD-best.jsonl` (`src/index.js:215-221`).

---

## B. Model-Routing Plugin (`routed-harness`)

### Architecture and Component Separation
| Component | File | Responsibility | Owner |
|---|---|---|---|
| Policy configuration | `policy/policy.json`, `POLICY.md` | Declarative allow-list, cost ceiling, latency target, sensitive-path minimum tier, step-up/down thresholds, default cache TTL | Security + Platform Engineering |
| Policy evaluator | `src/policy.js` (`applyPolicy`) | Enforces allow-list, pricing completeness, sensitive-path floor, cost ceiling, and stay-vs-switch economics | Platform Engineering |
| Decision interface | `src/engines/interface.js` (`validateSuggestion`) | Validates engine advice contract: `{ targetTier, reason, confidence }` | Platform Engineering |
| Rules engine | `src/engines/rules.js` (`RulesEngine`) | Deterministic tier recommendation from session signals (`ROUTER_ENGINE=rules`, default) | Platform Engineering |
| Optional LLM engine | `src/engines/llm.js` (`LlmEngine`) | OpenAI-compatible HTTP advice endpoint (`ROUTER_ENGINE=llm`, `temperature: 0`, JSON response) | Platform Engineering |
| Switch-cost model | `src/switch-cost.js` (`estimateNextCall`) | Pre-call input-side cost estimate for staying on `current` vs switching to `candidate` | Platform Engineering |
| Sub-task spec builder | `src/subtask-spec.js` (`buildSubtaskSpec`) | Builds isolated handoff spec (`goal`, `relevantFiles`, `constraints`, `parentFindings`, `acceptanceTests`); isolated child execution is not yet integrated | Platform Engineering |
| Trace & usage helper | `src/trace.js` (`appendJsonl`, `extractUsage`) | Writes JSONL trace lines (`0600` mode) and extracts `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens`, `cost` | Platform Engineering |
| Pi lifecycle extension | `src/index.js` (`routedHarness`) | Hooks `session_start`, `turn_start`, `tool_execution_end`, `session_compact`, `message_end`, `turn_end`, `agent_settled`; `/route` command | Platform Engineering |

### Engine vs. Policy Authority
- **The decision engine advises:** `RulesEngine` or `LlmEngine` outputs `{ targetTier: "economy" | "standard" | "frontier", reason: string, confidence: 0..1 }`. `LlmEngine` receives only `{ currentTier, signals, eligibleTiers }` — never raw task text (`src/engines/llm.js:32-37`).
- **The policy decides:** `applyPolicy()` (`src/policy.js:8-47`) is the final authority. An engine recommendation can never select an unlisted model, bypass a missing price, exceed `taskCostCeilingUsd`, or drop below `sensitiveMinimumTier` (`frontier`). User task text must never lower a sensitive-path floor.

### Active Policy Rules (`policy/policy.json` v`0.1.0` & `POLICY.md`)
- **Starter state note:** The repository's `policy/policy.json` intentionally ships with `"models": []` until Copperline's target pool is activated (`README.md:33`). Copperline's operational world assumes the configured two-provider pool in Section C.
- **Tiers:** `economy < standard < frontier`.
- **Sensitive paths:** `["payments/", "auth/", "security/"]` require `sensitiveMinimumTier: "frontier"`. Forced step-up bypasses the `switching > stay` cost block (`src/policy.js:39-44`).
- **Task cost ceiling:** `taskCostCeilingUsd: 2.0`. Once `taskSpendUsd >= 2.0`, `applyPolicy` returns `stay` (`task_cost_ceiling_reached`).
- **Latency target:** `latencyTargetMs: 45000` (documented as advisory; `src/policy.js` does not yet enforce predicted latency).
- **Step-up rule:** `RulesEngine` recommends `frontier` when `>= 2` of `{ recentToolFailure, repeatedFileEdits (>=2), noProgressTurns >= 2 }` are true (`src/engines/rules.js:6-18`).
- **Step-down rule:** `RulesEngine` recommends `economy` when `cleanTurns >= 3` (`src/engines/rules.js:19-24`). *(Known gap: `POLICY.md` specifies stepping down by one tier, whereas `RulesEngine` jumps directly to `"economy"`.)*
- **Effort selection:** Effort (`thinkingLevel`) is not yet independently routed by `routed-harness`; Pi clamps `thinkingLevel` automatically on `pi.setModel()`.
- **No-switch conditions:** Routing disabled or pinned; `<2` models configured; no eligible candidate; already on candidate; `taskSpendUsd >= taskCostCeilingUsd`; `estimates.stay.totalUsd == null` or `estimates.switch.totalUsd == null` or `switching > stay` (except `forcedStepUp`).

### Known Starter Implementation Defects (Tracked in `KNOWN_GAPS.md`)
1. **Sensitive-path detection inspects only `latestUserText(ctx)`** (`src/index.js:159-160`, `src/policy.js:3-6, 15`), ignoring file paths observed in `tool_execution_end`.
2. **Global cache lifetime (`cacheWarmDefaultMs: 300000`)** applies uniformly to every model/provider (`src/index.js:173`, `src/switch-cost.js:18`).
3. **Zero `cacheWrite` falsy/nullish bug:** `rate(candidate, "cacheWrite") ?? rate(candidate, "input")` (`src/switch-cost.js:20`) treats `cacheWrite: 0` (used in Pi's OpenAI catalog) as `$0.00` instead of falling back to `input`.
4. **Input-only estimate:** `estimateNextCall()` sets `outputUsd: 0` (`src/switch-cost.js:24-25`).
5. **Single `pendingDecision` slot** (`src/index.js:49, 215-221`) drops trace records if a call aborts/errors without an assistant `message_end`.
6. **Duplicate candidate selection:** `src/index.js:162-165` picks a candidate before calling `applyPolicy`, which independently picks `candidates[0]` (`src/policy.js:20-29`).
7. **Effort & 1-tier step-down gaps:** `validateSuggestion()` (`src/engines/interface.js:5-16`) omits reasoning `effort`, `RulesEngine` jumps straight to `"economy"` instead of stepping down one tier as `POLICY.md` specifies, and `receipt` (`src/index.js:249-260`) leaves `estimatedPinnedFrontierCostUsd: null` and `modelMix` as a placeholder string.

---

## C. Model Providers and Pool

Copperline's approved two-provider, three-tier model pool (verified against Anthropic and OpenAI documentation — `Prompt caching prices A`, `Prompt caching prices B` — and `@earendil-works/pi-ai@1.8.0` built-in model catalogs `anthropic.models.js` and `openai.models.js`):

| Tier | Provider | Model ID | Input ($/1M) | Cached Input / Read ($/1M) | Cache Write ($/1M) | Output ($/1M) | Context Window | Max Output | Reasoning |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `economy` | `openai` | `gpt-5-mini` | $0.25 | $0.025 (0.10x) | $0 surcharge (standard $0.25 on miss)* | $2.00 | 400,000 | 128,000 | Yes |
| `standard` | `anthropic` | `claude-sonnet-4-6` | $3.00 | $0.30 (0.10x) | $3.75 (5m, 1.25x) / $6.00 (1h, 2.0x) | $15.00 | 1,000,000 | 128,000 | Yes |
| `frontier` | `anthropic` | `claude-opus-4-6` | $5.00 | $0.50 (0.10x) | $6.25 (5m, 1.25x) / $10.00 (1h, 2.0x) | $25.00 | 1,000,000 | 128,000 | Yes |

- **Date verified / source:** all five prices per model were checked against the providers' own pricing pages on **2026-12-09** (Anthropic `platform.claude.com/docs/en/about-claude/pricing`; OpenAI `developers.openai.com/api/docs/pricing`) and against Pi 1.8.0's catalog; see `interim/SOURCES.md` §4. Cache lifetimes: Anthropic 5 min / 1 h (explicit); OpenAI `in_memory` ~5–10 min up to 1 h, or `24h` (default for orgs without ZDR).
- **Price ratio verification:** Frontier (`claude-opus-4-6`) vs Economy (`gpt-5-mini`) is **20.0x** on input (`$5.00 / $0.25`) and **12.5x** on output (`$25.00 / $2.00`), exceeding the >=3x requirement. Even Standard (`claude-sonnet-4-6`) vs Economy is **12.0x** input / **7.5x** output.
- **\*OpenAI `cacheWrite` nuance:** Pi 1.8.0's `openai.models.js` sets `cacheWrite: 0` on `gpt-5-mini` because OpenAI automatic caching charges no separate write surcharge above the standard `$0.25/M` input rate on a cache miss. On `routed-harness` `src/policy.js:13` + `src/switch-cost.js:20`, entering `cacheWrite: 0` causes `switch.inputUsd` to compute `$0.00` instead of `$0.25/M`; entering `cacheWrite: 0.25` models the true uncached write/miss cost.
- **Anthropic cache details (`Prompt caching prices A`):** Requires explicit `cache_control: { type: "ephemeral" }` breakpoints. Default TTL is **5 minutes** (1.25x write, refreshed on every hit); optional **1-hour TTL** (`ttl: "1h"`) costs **2.0x** write. Claude 4.6 models (`claude-sonnet-4-6`, `claude-opus-4-6`) charge `0.10x` for cache reads, while newer Claude 5.5 models (`claude-sonnet-5-5`, `claude-opus-5-5`) charge `0.05x`. Minimum cacheable prefix length is model-dependent (512 to 4,096 tokens across Claude models; **unknown/unverified for exact `claude-sonnet-4-6` / `claude-opus-4-6` breakpoints without inspecting `cache_creation_input_tokens` in a live API response**, though docs state 1,024–4,096 tokens across Claude 4.x models). US-only `inference_geo` adds 1.1x (not enabled by Copperline).
- **OpenAI cache details (`Prompt caching prices B`):** Automatic for prompts **>= 1,024 tokens** (evaluated in 128-token increments), reported in `usage.prompt_tokens_details.cached_tokens`. Standard in-memory cache persists **5–10 minutes** of inactivity (up to **1 hour** during off-peak periods) and depends on machine routing affinity; extended retention (**up to 24 hours**, or `prompt_cache_options.ttl` where supported) is available on eligible non-ZDR orgs. **Unknown/unverified:** Exact machine-routing hit rate and whether Copperline's org has ZDR disabled for 24h retention must be confirmed from OpenAI org settings and live response `cached_tokens` telemetry.

---

## D. Cache and Routing Behavior

### Verified Provider Behavior vs. Plugin Assumptions

| Aspect | Verified Provider / Pi Behavior | Current `routed-harness` Assumption / Behavior |
|---|---|---|
| **Warm cache reads** | Anthropic charges 0.10x input (`$0.30/M` Sonnet 4.6, `$0.50/M` Opus 4.6); OpenAI charges 0.10x (`$0.025/M` `gpt-5-mini`) for matching prefix >= 1,024 tokens | `estimateNextCall()` uses `cacheRead` whenever `now - lastCallAt <= cacheWarmDefaultMs` (`300000 ms`) |
| **Cache writes** | Anthropic charges 1.25x (5m) or 2.0x (1h) on first write/expiry; OpenAI `gpt-5-mini` automatic caching charges standard 1.0x input (`$0.25/M`) on miss (`cacheWrite: 0` surcharge) | `estimateNextCall()` uses `rate(candidate, "cacheWrite") ?? rate(candidate, "input")`. Treats `0` as `$0.00` instead of `input`; ignores 1h 2.0x tier |
| **Cache lifetime** | Anthropic: 5m default (reset on read) or 1h explicit; OpenAI: 5–10m up to 1h off-peak in-memory, or up to 24h extended retention on eligible models | Single global `cacheWarmDefaultMs: 300000` (5 min) across all providers and models |
| **Model switch** | Prefix KV cache is per-model/per-deployment; switching invalidates reuse on target. Pi's `transformMessages()` drops prior model's `thinking` blocks | Treated as cold write on target model; plugin ignores thinking-block loss |
| **Compaction (`session_compact`)** | Summarizes/truncates earlier conversation turns, breaking prefix byte equality (`Prompt caching prices A/B`) | `src/index.js:128-131` sets `state.lastCallAt = null`, correctly marking cache cold |
| **Idle session** | Cache expires after provider TTL (5m, 1h, or 5–10m/off-peak 1h/24h) | `now - state.lastCallAt > cacheWarmDefaultMs` marks `cacheWarm: false` |
| **Why switching increases cost** | On a 60k-token warm Sonnet prefix (`$0.018` stay), switching up to Opus 5m write costs `60k * $6.25/M = $0.375` (20.8x this turn). Even switching down to `gpt-5-mini` (`$0.015`) is followed by a massive `$0.375`–`$0.60` write if the task steps back up | `applyPolicy()` blocks switch when `switch.totalUsd > stay.totalUsd` unless `forcedStepUp`, but only evaluates **one** next call (myopic, input-only) |
| **Usage reconciliation** | Anthropic returns `input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`; OpenAI returns `prompt_tokens`, `prompt_tokens_details.cached_tokens`, `completion_tokens` | `src/trace.js:9-20` reads `u.cacheRead ?? u.cache_read_input_tokens` and `u.cacheWrite ?? u.cache_creation_input_tokens` (exact mapping for OpenAI `cached_tokens` via Pi's `pi-ai` adapter requires provider-by-provider validation) |

---

## E. CI, Monitoring, and Observability

### Build, Test, and Deployment Pipeline
- **CI checks (GitHub Actions):** Runs `node --test` (`test/policy.test.js`, `test/switch-cost.test.js`, `test/subtask-spec.test.js`) and `npm run check` (`node --check` on `src/index.js`, `src/policy.js`, `src/switch-cost.js`). Note: unit tests do not spin up Pi 1.8.0 or Harbor containers.
- **Packaging & deployment:** Plugin is distributed from Copperline's internal repo into the pinned Harbor worker Docker image (`node:26-bookworm-slim`, `USER runner`, `WORKDIR /workspace`). API keys are injected at runtime via environment variables; never baked into images.
- **Harbor evaluation runs:** Developer Productivity runs Harbor `0.28.0` batch jobs across configurations **A** (pinned frontier), **B** (pinned economy), and **Best** (`routed-harness`), preserving raw output in `runs/` and decision traces in `traces/`.

### Dashboards, Logs, and What a Responder Can Inspect
During an incident, an on-call responder has access to:
1. **Model-Routing Decision Dashboard (Datadog / internal Grafana):** Aggregates `traces/YYYY-MM-DD-best.jsonl` by `taskId`, `policyVersion`, `engine`, `action`, `rule`, `from`, `to`, `estimates.cacheWarm`, `estimates.cacheAgeMs`, and switch counts.
2. **Cost & Usage Dashboard (Finance):** Joins dated provider price snapshots, provider API billing exports (`request_id`, `model`, `input`, `cached_tokens` / `cache_read_input_tokens`, `cache_creation_input_tokens`, `output`, `cost`), and `runs/YYYY-MM-DD-receipt.json`.
3. **Trace & Session Store:** Per-decision JSONL records in `traces/` (`timestamp`, `policyVersion`, `engine`, `engineInput`, `engineOutput`, `action`, `rule`, `from`, `to`, `estimates`, `actualUsage`, `actualModel`, `taskOutcome`), Pi session `.jsonl` transcripts (recording `model_change`, `compaction`, `message` with `thinking`/`text`/`toolCall` blocks), and tool execution logs (`tool_execution_end`).
4. **Alerts:**
   - **Compliance Alert (`SEV-2`):** Fired by post-run git/tool audit when a commit or `edit`/`write` touches `payments/`, `auth/`, or `security/` on a non-`frontier` model.
   - **Cost Anomaly Alert:** Fired when single-turn actual cost exceeds pre-call estimate by `> 2.0x` or task spend approaches `taskCostCeilingUsd`.
   - **Switch / Auth Error Alert:** Fired on `pi_set_model_failed` or `candidate_missing_from_pi_registry` trace rules.

---

## F. Ownership and Escalation

| Component / Area | Primary Owner | Secondary / Escalation |
|---|---|---|
| **Engineering Teams (users)** | Engineering Managers (Payments, Auth, Risk, Merchant API) | VP of Engineering (policy/product sign-off) |
| **Pi Platform & Runtime** | Platform Engineering (Harnesses team) | Developer Productivity (container packaging) |
| **Routing Plugin (`src/`)** | Platform Engineering (Routing maintainers) | — |
| **Policy Configuration (`policy/policy.json`, `POLICY.md`)** | Security Engineering (sensitive-path floors & allow-list) + Platform Engineering (rules/ceilings) | VP of Engineering (cost ceiling approval) |
| **Model Providers & API Credentials** | Security Engineering (API keys, ZDR/data residency) + Platform Engineering (provider configs) | Vendor / Provider Support |
| **CI/CD & Harbor Evaluation Runner** | Developer Productivity | Platform Engineering |
| **Observability & Trace Collection** | Platform Engineering (Observability) | Developer Productivity (Harbor log retention) |
| **Cost Monitoring & Price Snapshots** | Finance / FinOps | Platform Engineering |
| **Incident Response** | Platform Engineering (primary on-call) | Developer Productivity (Harbor/container issues); Security (sensitive-path compliance breach); Finance/Provider Support (billing discrepancies) |

