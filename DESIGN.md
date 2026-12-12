# Design (package v0.2.0; base policy v0.2.0; free-route policy v0.3.0-free)

## Scope

Model routing inside Pi only. We do not choose between Pi, Claude Code, Codex CLI, or other harnesses.

## Components

- `engines/interface.js`: common suggestion contract.
- `engines/rules.js`: non-LLM engine using run signals.
- `engines/llm.js`: optional remote decision engine. Its output is untrusted advice.
- `policy.js`: allow-list, task ceiling, sensitive-path floors, step-up/down and no-switch rules.
- `switch-cost.js`: pre-switch estimate for stay vs switch.
- `index.js`: Pi lifecycle hooks, `/route`, receipts and traces.

## Routing levels

1. Between LLM calls in the current session: the extension evaluates signals at `turn_start`; it does not rewrite the prompt or transcript.
2. Fresh-context sub-task: implemented in `src/subtask.js` (see the section below). Spec contains goal, files, constraints, acceptance tests and parent findings, never the parent history.

## Context integrity

Pi owns the main session's prompt, tools, transcript and compaction. The extension does not rewrite `context` or `before_provider_request`. A model switch is assumed to lose the old model's provider cache and may drop incompatible thinking blocks. `session_compact` resets the cache-warmth tracker. These behaviors must be verified in a pinned Pi/Harbor run.

## Switch economics

Before a model change, estimate the next-call cost for staying and switching. The calculation uses prefix tokens, elapsed time since the last call, cache lifetime and configured input/cache-read/cache-write rates. Prices are USD per million tokens. After the response, actual usage is captured where Pi/provider metadata exposes it. Missing provider cache usage remains `null`, not fabricated as zero.

## Switch timing

Pi's `turn_start` occurs before each turn's model request. The extension calls `pi.setModel()` there. A local Harbor smoke on 2026-12-12 observed `pi.setModel()` switch from Gemini to NVIDIA at `turn_start`; two subsequent calls used NVIDIA. This verifies the switch in that smoke scenario only, not every active-run timing edge case or held-out task.

## Data flow (base policy v0.2.0; free-route policy v0.3.0-free)
`tool_execution_start` records normalised paths -> `turn_start` builds signals (tool failure, repeated edits, no-progress turns, context use) -> engine returns `{targetTier, reason}` (advice) -> `applyPolicy` computes the floor from observed paths and task text, limits step-down to one tier, picks one candidate, prices it with `estimateNextCall`, and returns `stay | switch | blocked` plus the rule name -> `pi.setModel()` if `switch` -> `message_end` stores actual usage (null if absent) -> decision flushed to `traces/<date>-<label>.jsonl` -> `agent_settled` writes the receipt. `tool_call` independently refuses `edit`/`write` on sensitive paths while the model is under the floor (bash is not covered; KNOWN_GAPS #13).

## Worked switch decision (reproduce: `node scripts/switch-example.mjs`)

Policy v0.2.0 prices, 800 assumed output tokens. The engine asks to step down from `frontier` (Opus 4.6) to `standard` (Sonnet 4.6).

| Prefix | Idle since last call | Stay on Opus | Switch to Sonnet | Result |
|---|---|---|---|---|
| 20k tokens | 30 s (cache warm) | cache read: 20k × $0.50/M + output = **$0.030** | cold cache write: 20k × $3.75/M + output = **$0.087** | stay (`switch_first_call_cost_exceeds_stay`) |
| 150k tokens | 30 s (warm) | **$0.095** | **$0.575** | stay: the larger the prefix, the more a cold write costs |
| 20k tokens | 600 s (cold: >300 s TTL) | cache write: 20k × $6.25/M + output = **$0.145** | **$0.087** | switch |
| 150k tokens | 600 s (cold) | **$0.958** | **$0.575** | switch |

Two inputs decide it. **Cache warmth**: a warm cache makes staying ~6× cheaper than any switch (cache read $0.50/M vs write $3.75/M), so the first call after a switch has to be repaid by later savings. **Prefix size**: the cold-write penalty scales linearly with the prefix, so a switch that is harmless at 20k is a $0.48 loss at 150k. The gate compares only the *first* call; the per-call saving after that (Sonnet is 40% cheaper per token than Opus) is not credited, which is deliberately conservative and means the router will sometimes decline a switch that would have paid for itself over many turns. A switch to a different model is always costed cold because caches are per provider/model. Going *up* (Sonnet→Opus, 150k warm: $0.057 stay vs $0.958 switch) is only taken when the sensitive-path floor forces it, never on economics.

## Tier rule (precise)

1. The engine returns a *requested* tier (advice from signals).
2. Policy limits step-down to **one tier** below the current one; a larger drop is clamped to that step (`steppedDownLimited`). A step-down *can* lower the tier.
3. Policy then raises the result to the **sensitive-path floor** (`frontier` for `payments/`, `auth/`, `security/`) if observed paths or task text are sensitive. The floor only raises; it is applied last, so it overrides both engine advice and a step-down.
4. One candidate is picked at that tier, priced, and compared with staying. Step-up on engine advice needs two independent signals (in the engine); a floor step-up bypasses economics but is blocked, not downgraded, if it exceeds the cost ceiling or no floor model exists.

Path matching is in `src/paths.js` (`pathIsSensitive`, whole-segment, normalised); `src/policy.js` calls it and `src/index.js` feeds it observed tool paths.

## Fresh-context sub-task (implemented in `src/subtask.js`)

`/route subtask <goal> [-- files]` builds a spec, routes it, and runs a one-shot child Pi (`pi -p --no-session`) given only the rendered spec. `runSubtask()` never receives the parent transcript, never appends to it, and never calls `setModel` on the parent. Because the child starts with an empty cache there is no switch penalty; its prefix is priced cold, and the sensitive floor still forces `frontier` (blocked if unavailable, runner not called). Tests (`test/subtask.test.js`, `test/extension.test.js`) plant canary strings in a parent transcript and assert they never reach the child prompt, that the transcript hash and parent model are unchanged, and that sensitive files route to `frontier`. The child run itself is only tested with an injected runner; a live child Pi run is not yet recorded (KNOWN_GAPS #4).
