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
2. Fresh-context sub-task: planned contract is a written spec containing goal, relevant files, constraints, acceptance tests and parent findings, without parent conversation history. The current starter records the spec and tests the spec builder; isolated child execution is a next implementation milestone and is not yet claimed as complete.

## Context integrity

Pi owns the main session's prompt, tools, transcript and compaction. The extension does not rewrite `context` or `before_provider_request`. A model switch is assumed to lose the old model's provider cache and may drop incompatible thinking blocks. `session_compact` resets the cache-warmth tracker. These behaviors must be verified in a pinned Pi/Harbor run.

## Switch economics

Before a model change, estimate the next-call cost for staying and switching. The calculation uses prefix tokens, elapsed time since the last call, cache lifetime and configured input/cache-read/cache-write rates. Prices are USD per million tokens. After the response, actual usage is captured where Pi/provider metadata exposes it. Missing provider cache usage remains `null`, not fabricated as zero.

## Switch timing

Pi's `turn_start` occurs before each turn's model request. The extension calls `pi.setModel()` there. A local Harbor smoke on 2026-12-12 observed `pi.setModel()` switch from Gemini to NVIDIA at `turn_start`; two subsequent calls used NVIDIA. This verifies the switch in that smoke scenario only, not every active-run timing edge case or held-out task.

## Data flow (base policy v0.2.0; free-route policy v0.3.0-free)
`tool_execution_start` records normalised paths -> `turn_start` builds signals (tool failure, repeated edits, no-progress turns, context use) -> engine returns `{targetTier, reason}` (advice) -> `applyPolicy` computes the floor from observed paths and task text, limits step-down to one tier, picks one candidate, prices it with `estimateNextCall`, and returns `stay | switch | blocked` plus the rule name -> `pi.setModel()` if `switch` -> `message_end` stores actual usage (null if absent) -> decision flushed to `traces/<date>-<label>.jsonl` -> `agent_settled` writes the receipt. `tool_call` independently refuses `edit`/`write` on sensitive paths while the model is under the floor (bash is not covered; KNOWN_GAPS #13).
