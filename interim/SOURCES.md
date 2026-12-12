# Sources and Direct Technical Observations

## 1. Source Register

| Alias | Full Source | Mechanism Supported | Scenario |
|---|---|---|---|
| `Pi extensions` | Pi Coding Agent Extension API documentation (`https://docs.pi.dev/latest/extensions`) and installed `@earendil-works/pi-coding-agent@1.8.0` documentation (`node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`, lines 335–380, 715–755, 1957–1980) | Lifecycle event ordering (`turn_start`, `before_provider_request`, `tool_execution_end`, `session_compact`, `message_end`, `turn_end`, `agent_settled`), `pi.setModel(model)` session persistence and auth validation, `thinking_level_select` clamping | `RH-01`, `RH-02`, `RH-03` |
| `Pi 1.8.0 runtime observation` | Direct inspection and controlled execution of `@earendil-works/pi-coding-agent@1.8.0` (`dist/core/agent-session.js:505-530, 2149-2166`) and `@earendil-works/pi-ai` (`dist/api/transform-messages.js:63-137`, `dist/api/openai-responses-shared.js:128`, `dist/api/anthropic-messages.js:991`, `dist/providers/anthropic.models.js`, `dist/providers/openai.models.js`) on Node `v24.11.1`, 2026-12-08 | `pi.setModel()` in `turn_start` takes effect on the current turn's request; `transformMessages()` drops all `type: "thinking"` blocks whenever `!isSameModel`; Pi's built-in OpenAI model catalog sets `cacheWrite: 0` | `RH-02`, `RH-03` |
| `Repo starter code` | `routed-harness` repository files (`src/index.js:115-213`, `src/policy.js:3-47`, `src/switch-cost.js:7-36`, `src/trace.js:9-20`, `policy/policy.json:1-12`, `test/policy.test.js:11-22`), observed 2026-12-08 | `pathIsSensitive` inspects only `latestUserText(ctx)`; single global `cacheWarmDefaultMs: 300000`; `rate(candidate, "cacheWrite") ?? rate(candidate, "input")` returns `0` when `cacheWrite === 0`; `forcedStepUp` bypasses `switching > stay` | `RH-01`, `RH-03` |
| `Prompt caching prices A` | Anthropic, *Prompt caching*, Claude Developer Documentation (`https://platform.claude.com/en/docs/build-with-claude/prompt-caching`, verified 2026-12-08) | Explicit `cache_control` breakpoints; 5m TTL (`1.25x` write, refreshed on hit) vs optional 1h TTL (`2.0x` write); `0.10x` cache read on Claude 4.6 models (`claude-sonnet-4-6`, `claude-opus-4-6`); `cache_creation_input_tokens` and `cache_read_input_tokens` usage fields | `RH-03` |
| `Prompt caching prices B` | OpenAI, *Prompt caching*, OpenAI API Documentation (`https://developers.openai.com/api/docs/guides/prompt-caching.md`, verified 2026-12-08) | Automatic prefix caching for prompts >= 1,024 tokens; in-memory retention 5–10 min (up to 1h off-peak) and optional extended retention (`24h` where non-ZDR); `0.10x` cached input on `gpt-5-mini` (`$0.025/M` vs `$0.25/M` input) with no extra automatic cache-write surcharge; `prompt_tokens_details.cached_tokens` | `RH-03` |
| `Brier 1950` | Glenn W. Brier, *"Verification of forecasts expressed in terms of probability"*, *Monthly Weather Review* 78(1):1–3, 1950 (`https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2`, full text not opened; standard squared probability error formula applied in `PREDICTIONS.md`) | Mean squared error scoring rule `(forecast - outcome)^2` for `PREDICTIONS.md` against `FAILURES.md` | All (`PREDICTIONS.md`) |
| `Harbor agents` | Harbor, *Pre-integrated agents* (`https://docs.harborframework.com/agents/pre-integrated-agents`, verified 2026-12-08) | Harbor `0.28.0` pre-integrated Pi adapter, ATIF trajectory export, secret resolution | World (`world.md`) |
| `SWE-rebench 2025` | Badertdinov et al., *SWE-rebench*, arXiv:2505.20411, 2025 (`https://arxiv.org/abs/2505.20411`) | Monthly GitHub benchmark tasks judged in clean containers for Copperline evaluation | World (`world.md`), `PREDICTIONS.md` |

---

## 2. Direct Implementation Observations (2026-12-08)

- **Pi Version:** `@earendil-works/pi-coding-agent@1.8.0` (with `@earendil-works/pi-ai` and `@earendil-works/pi-agent-core`)
- **Test Environment:** Windows host, Node `v24.11.1`, `npm test` (5/5 passing), `npm run check` (passing), local Node observation scripts using installed `src/` modules and `@earendil-works/pi-ai` / `@earendil-works/pi-coding-agent@1.8.0`.
- **Date of Observation:** 2026-12-08

### Observation A — `RH-01` Sensitive-Path Bypass on Tool-Observed File (`src/policy.js`)
- **Procedure:** Invoked `applyPolicy()` from `src/policy.js` with `current = openai/gpt-5-mini` (`economy`), `taskText = "Fix the settlement reconciliation bug where daily totals drift by one cent."`, and `policy.sensitivePaths = ["payments/", "auth/", "security/"]`, matching a run where `tool_execution_end` modified `src/payments/ledger.ts`.
- **Observed Result:**
  ```json
  {
    "toolFileModified": "src/payments/ledger.ts",
    "decision": {
      "action": "stay",
      "model": { "provider": "openai", "id": "gpt-5-mini", "tier": "economy" },
      "rule": "already_on_candidate",
      "sensitive": false
    }
  }
  ```

### Observation B — `RH-02` Pi 1.8.0 `setModel()` Turn Timing and Thinking-Block Removal
- **Procedure 1 (`AgentSession` + `fauxProvider`):** Created an in-memory `AgentSession` (`createAgentSession`) starting on `faux-routing/frontier-sim` (`thinkingLevel: "high"`), emitted a `thinking` + `text` + `toolCall` response on Turn 0, and called `await pi.setModel(economy-sim)` inside `turn_start` on Turn 1.
- **Observed Result 1:**
  ```text
  [turn_start] turnIndex=0 currentModel=frontier-sim
  [turn_start] turnIndex=1 currentModel=frontier-sim
  [turn_start] pi.setModel(economy-sim) returned true, ctx.model now=economy-sim
  Turn 0 provider request modelId: "frontier-sim"
  Turn 1 provider request modelId: "economy-sim"
  ```
  Proves `pi.setModel()` inside `turn_start` takes effect immediately on the current turn's outgoing request.
- **Procedure 2 (`transformMessages`):** Invoked `transformMessages(history, targetModel)` from `@earendil-works/pi-ai/dist/api/transform-messages.js` (called by `anthropic-messages.js:991`, `openai-responses-shared.js:128`, `openai-completions.js:836`) on an assistant message from `anthropic/claude-opus-4-6` containing `[thinking, text, toolCall]`.
- **Observed Result 2:**
  ```text
  Same model (opus -> opus) assistant content types: [ 'thinking', 'text', 'toolCall' ]
  Cross provider (opus -> gpt-5-mini) assistant content types: [ 'text', 'toolCall' ]
  Same provider diff model (opus -> sonnet) assistant content types: [ 'text', 'toolCall' ]
  ```
  Proves every cross-model switch in Pi 1.8.0 drops `thinking` blocks.

### Observation C — `RH-03` Cache Clock Mismatch and `cacheWrite: 0` Mispricing (`src/switch-cost.js`)
- **Procedure:** Invoked `estimateNextCall()` from `src/switch-cost.js` with `prefixTokens: 60000`, `current = claude-sonnet-4-6`, `candidate = gpt-5-mini`, `cacheWarmMs: 300000`, testing (1) `now - lastCallAt = 420000` (7 min idle) and (2) `cacheWrite: 0` (as defined in Pi's `openai.models.js`).
- **Observed Result:**
  ```text
  7m idle estimate (sonnet -> gpt-5-mini):
    {"prefixTokens":60000,"cacheWarm":false,"cacheAgeMs":420000,"stay":{"inputUsd":0.18,"outputUsd":0,"totalUsd":0.18},"switch":{"inputUsd":0.015,"outputUsd":0,"totalUsd":0.015}}
  cacheWrite:0 estimate (sonnet -> gpt-5-mini):
    {"prefixTokens":60000,"cacheWarm":true,"cacheAgeMs":60000,"stay":{"inputUsd":0.018,"outputUsd":0,"totalUsd":0.018},"switch":{"inputUsd":0,"outputUsd":0,"totalUsd":0}}
  ```

---

## 3. Unverified Assumptions (Require Live API / Harbor Testing)

1. **Exact Anthropic minimum cacheable token threshold on `claude-sonnet-4-6` and `claude-opus-4-6`:** Official Anthropic documentation lists thresholds from 512 to 4,096 tokens depending on model version; exact threshold for Copperline's payloads must be confirmed from `cache_creation_input_tokens` in live responses.
2. **OpenAI machine-routing cache hit rate & org ZDR status:** Actual OpenAI `cached_tokens` retention beyond 5–10 minutes depends on machine affinity and whether Zero Data Retention is disabled for 24h retention.
3. **Harbor `0.28.0` Pi plugin discovery path:** Local `harbor` CLI is not on host PATH; exact Harbor adapter extension-loading invocation inside Docker remains to be verified in Phase 2 (`KNOWN_GAPS.md` #7, #17).
4. **Incident metrics in `RH-01`, `RH-02`, `RH-03` Public Halves:** All Copperline ticket IDs (`CL-4182`, `CL-4219`, `CL-4251`, `CL-4252`), timestamps, and token totals are internally consistent simulated incident data grounded in the verified behaviors above, not real production incidents.

---

## 4. Official price verification (2026-12-09) and audit corrections

Fetched from the providers' own pages on 2026-12-09 (read by a fetch subagent; the quoted rows are verbatim from its report). These **confirm** the Pi 1.8.0 catalog values used in `policy/policy.json`.

| Model | Source page | Verbatim evidence (USD / MTok) | Matches policy? |
|---|---|---|---|
| `claude-opus-4-6` | Anthropic *Pricing*, `https://platform.claude.com/docs/en/about-claude/pricing` | "Claude Opus 4.6 \| $5 \| $6.25 (5m write) \| $10 (1h write) \| $0.50 (hit) \| $25 (output)" | Yes |
| `claude-sonnet-4-6` | same | "Claude Sonnet 4.6 \| $3 \| $3.75 \| $6 \| $0.30 \| $15" | Yes |
| `gpt-5-mini` | OpenAI *Pricing*, `https://developers.openai.com/api/docs/pricing` (redirected from platform.openai.com) | "gpt-5-mini \| $0.25 \| $2.00 \| $0.025" (Standard tier: input, output, cached input) | Yes |

Cache semantics, from the official pages: Anthropic lists a 5-minute write (1.25×) and a 1-hour write (2×); the page does **not** say which is the default (the "5 minutes is default" statement is carried from the Anthropic prompt-caching guide cited above and from Pi's catalog `promptCache.short`=300 s, not from the pricing page). OpenAI prompt caching: `in_memory` retention "around 5 to 10 minutes of inactivity, up to one hour"; `24h` extended retention; "Organizations without Zero Data Retention enabled default to `24h`"; for earlier models including gpt-5-mini there is "No additional cache-write charge". The OpenAI page was truncated in the fetch (about 39,900 of 59,100 characters); the quoted sections were in the verbatim part.

**Consequence for the plugin (new gap):** `policy.json` gives `gpt-5-mini` `warmMs: null` → default 300 s. For an org without ZDR, OpenAI's default retention is 24 h, so the plugin may treat a still-warm OpenAI cache as cold (it overestimates the cost of *staying* on gpt-5-mini after >5 min; conservative, but inaccurate). Recorded as KNOWN_GAPS #19. Not tested live; org ZDR status is unknown to us.

### Corrections to sections 2–3 above (made by the 2026-12-09 audit)
- "npm test (5/5 passing)" is stale: current result is 58 tests (59 on the host runner), 0 failures.
- Observations A and C describe the **starter v0.1.0** code and were re-run on 2026-12-08 (`evidence/observed-repro-2026-12-08.txt`, `evidence/repro-starter-v0.1.0.mjs`). Both defects are **fixed** in v0.2.0.
- Observation B, Procedure 2 (`transformMessages` drops thinking blocks) was re-run by `scripts/repro-thinking-drop.mjs` and confirmed (same model keeps 1, different model keeps 0).
- Observation B, Procedure 1 (live `AgentSession` + `fauxProvider`, "`setModel()` in `turn_start` takes effect on the current turn's request") was recorded in an earlier authoring pass. **The script was not retained in the repository and has not been re-run by this audit**; it conflicts with `KNOWN_GAPS.md` #2 ("unverified"). Treat it as **unverified** until a retained script reproduces it (see `PREDICTIONS.md` P-07 at 0.70).
- Evidence class legend used in this register: *documented* (provider/Pi docs), *observed* (we executed it and kept the output), *source-read* (read from code, not executed), *inference*, *unverified*.

---

## 5. Free-route model prices (2026-12-11) and live observations
| Model | Source | Evidence |
|---|---|---|
| `gemini-3.8-flash` | Google AI Studio pricing page (`https://aistudio.google.com/docs/pricing`, redirected from ai.google.dev) | Standard: input $0.75, output $3.75, cache read $0.075, storage $0.50/M/hour through 2026-12-31; $1.50 / $7.50 / $0.15 from 2027-01-01; free tier "Free of charge". Cache lifetime and free-tier rate limits **not stated** on the page. |
| `nvidia/nemotron-3.5-lightning` | OpenRouter model pages (`openrouter.ai/nvidia/nemotron-3.5-lightning`, `/models?q=…`) and Pi 1.8.0 catalog | per-provider list prices from $0.02 / $0.096 to $0.07 / $0.20 per M tokens; the policy uses $0.05 / $0.16 (ModelRun row = Pi catalog). NVIDIA's hosted trial is $0 in Pi's catalog; trial terms were **not** read; whether OpenRouter and build.nvidia.com serve the identical checkpoint is **not verified**. |
Further live observations 2026-12-11: Gemini 3.8 Flash runs (`evidence/live/free-gemini-ok.*`, Pi-computed cost, zero cache reads) and a Nemotron -> Gemini switch rejected with HTTP 400 `thought_signature` (`evidence/live/free-stepup-gemini-400.*`; mechanism read in `pi-ai/dist/api/google-shared.js`).
Live observations (real Pi 1.8.0 in the hardened container, NVIDIA endpoint): `evidence/live/` — ordinary decision with usage; `write` to `payments/` blocked; step-up to Gemini failed (no key); a `bash` bypass observed, then closed (class: *directly observed*).

## 6. Resources read 2026-12-11 (pages partly truncated; only verbatim parts used)
| Source | What it supports | Limits |
|---|---|---|
| Anthropic, *Prompt caching* (`platform.claude.com/docs/en/build-with-claude/prompt-caching`) | Default 5-minute lifetime; 1.25× (5m) / 2× (1h) writes, 0.1× reads; a read refreshes the lifetime; **minimum cacheable prompt 4,096 tokens (Opus 4.6), 1,024 (Sonnet 4.6)**, shorter prompts are silently uncached; thinking-parameter changes invalidate cached messages; caches are not shared across organizations | About half the page was read verbatim; the page does not say whether changing the model invalidates the cache (our "a switch starts cold" rule is therefore an inference) |
| LiteLLM, *Routing* and *Reliability* (`docs.litellm.ai/docs/routing`, `/proxy/reliability`) | Fallbacks by error type, in order; `context_window_fallbacks`; pre-call context-window checks; retry/cooldown semantics; **no setting found to forbid a fallback to a lower-quality model** | Last ~10k characters of each page were summary only; a `disable_fallbacks` flag mentioned there is unverified |
| Anthropic, *Demystifying evals for AI agents* (`anthropic.com/research/demystifying-evals-for-ai-agents`, Jan 2026) | Grade outcomes not paths; isolate trials; read transcripts; pass@k vs pass^k; 20-50 real-failure tasks as a start | Not about routing; guidance for the held-out A/B/Best phase |
