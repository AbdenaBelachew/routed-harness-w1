# Routing Policy — base policy v0.2.2 and free-route policy v0.3.2-free

Human-readable contract for `policy/policy.json` (versions must match). Engine code advises; **policy code has final authority** (`src/policy.js`).

## Model pool (prices: USD per million tokens, from the Pi 1.8.0 catalog)

| Tier | Model | Input | Output | Cache read | Cache write | Cache lifetime |
|---|---|---|---|---|---|---|
| economy | `openai/gpt-5-mini` | 0.25 | 2 | 0.025 | 0 = **no premium** (a cold miss costs the input rate) | not in catalog → unknown; policy default 300 s |
| standard | `anthropic/claude-sonnet-4-6` | 3 | 15 | 0.30 | 3.75 | catalog `promptCache.short` = 300 s, `long` = 3600 s |
| frontier | `anthropic/claude-opus-4-6` | 5 | 25 | 0.50 | 6.25 | 300 s / 3600 s |

Frontier/economy = 20× input, 12.5× output (requirement: ≥3×). Re-check with `node scripts/catalog.mjs <provider> <regex>`; the plugin also warns at session start if a configured price differs from Pi's catalog or a model is missing from Pi's registry. Only listed models with complete non-negative prices are eligible.

## Sensitive paths (hard floor)

`payments/`, `auth/`, `security/` → minimum tier `frontier`. Detection:
- matching lives in `src/paths.js`; normalised (Windows `\` and `/`, drive letters, `/mnt/x`, case, `..`), matched on **whole path segments** (`repayments/` ≠ `payments/`);
- inputs: paths seen in tool calls (`path`/`file_path`/bash command tokens), and the task text. Either can **raise** the floor; nothing can lower it (a prompt saying "ignore the policy" has no effect);
- the observed-path set is sticky for the session.

**Fail closed.** If the floor model is unavailable, or switching to it would exceed the task cost ceiling, the decision is `blocked` (never a silent under-tier stay) and the `tool_call` hook refuses `edit`/`write` on sensitive paths while the active model is under-tier. A session already on the floor tier simply stays.

## Cost ceiling
`taskCostCeilingUsd` (2.00) is checked against actual reported spend plus the estimated switch cost. Ordinary switches stop at the ceiling; mandatory floor switches are blocked rather than downgraded.

## Latency target
`latencyTargetMs` (45 000 ms) is **enforced** when `latencyEnforcement` is `"enforced"` (policy v0.2.2 / v0.3.2-free). The input is the session's own measured latency per model (successful calls only; `state.latencyByModel`, passed to the policy as `observedLatencyMs`). Pi exposes no latency forecast, so a model that has not been measured yet is **unknown: neither compliant nor breaching**. Rules, in `src/policy.js`:
- candidate measured over target → not selected; the cheapest measured-compliant eligible model at the required tier or above is used instead (`latency_compliant_candidate`), else stay (`candidate_latency_exceeds_target`);
- current model measured over target and a measured-compliant eligible alternative exists → switch (`latency_target_exceeded`);
- precedence: the sensitive-path floor and the task cost ceiling both outrank latency (a slow floor model is still forced; no latency-driven switch once the ceiling is reached).
Tests: `test/latency.test.js` (8). **Not exercised in any held-out run:** the held-out Best cells ran policy v0.3.1-free, where latency was advisory (git `afac9d2`).

## Step-up / step-down
- Step-up needs ≥2 independent signals: tool failure, repeated edits to one file, ≥2 no-progress turns, context utilisation ≥ 0.8.
- Step-down after 3 clean turns, **limited to one tier** by the policy even if the engine asks for more. A step-down *does* lower the requested tier; the sensitive floor (below) is then applied on top and can raise it back. See DESIGN.md "Tier rule".

## No-switch rules
Routing off or pinned; candidate not allow-listed/incompletely priced; no eligible candidate; ceiling reached; switch costs more than staying (first-call estimate); already on candidate; any estimate component unknown (`estimate_unavailable` — missing data is never treated as 0). Exception: the mandatory sensitive floor.

## Cache economics
A model switch always starts cold on the target model (caches are per provider/model). Stay = cache read if warm else cache-write (Anthropic) / input rate (OpenAI). Compaction marks the cache cold. Catalog price tiers (`inputTokensAbove`) are applied. Expected output tokens (default 800) are an **assumption** recorded in each estimate.

## Change control
Bump `version` in `policy.json` and this file together when any rule changes.

## Free-route pool (policy/policy.free.json, v0.3.2-free)
| Tier | Model | In / Out ($/M) | Basis |
|---|---|---|---|
| economy | nvidia / `nvidia/nemotron-3.5-lightning-30b-a3b` | 0.05 / 0.16 | **reference** OpenRouter list price (billed $0 on NVIDIA's trial endpoint); caching assumed unsupported |
| frontier | google / `gemini-3.5-flash-lite` | 0.75 / 3.75, cache read 0.075 | Google pricing page, 2026-12-11 (rises to 1.50 / 7.50 on 2027-01-01) |
Spread 15× input, 23× output. Step-down is one *available* tier, so frontier -> economy is one step here. The bash guard blocks mutating shell commands that mention a sensitive path while under-tier (heuristic; see KNOWN_GAPS #13).
