# Routing Policy — version 0.1.0 (starter)

This document is the human-readable contract for `policy/policy.json`.

## Model allow-list and tiers

Only models explicitly listed in `models` are eligible. Tier order is `economy < standard < frontier`.
No model may be selected if it is not in the allow-list or lacks complete, positive price metadata.

## Cost ceiling and latency target

- Per-task cost ceiling: configured in `taskCostCeilingUsd`.
- Latency target: configured in `latencyTargetMs`. The starter records observed call latency; it does not yet predict latency.
- The router does not claim that a cost ceiling is guaranteed. It is a guardrail applied to estimated spend.

## Sensitive paths

Work touching `payments/`, `auth/`, or `security/` has a minimum tier of `frontier`.
The decision engine cannot lower this floor. If no eligible frontier model is configured, the router stays on the current model and records `floor_unavailable`.

## Step-up

The deterministic engine recommends a step-up when at least two independent signals are present:
- failed command or test;
- repeated edits to the same file;
- two consecutive turns without progress (initial heuristic; validate against run traces).

The policy then enforces the sensitive-path floor and allow-list.

## Step-down

Step down by one tier only after three consecutive clean turns, with no recent tool failure and no sensitive path detected. The policy still prices the switch first.

## No-switch rules

Do not switch when:
- routing is disabled or a model is pinned;
- the candidate is not allow-listed or has incomplete pricing;
- a sensitive-path floor cannot be met;
- the task cost ceiling would be exceeded;
- the estimated first-call cost of switching exceeds staying, except when a required sensitive-path floor demands a step-up;
- the candidate is already active.

## Cache economics

A model switch is treated as a cache miss for the target model. The next-call estimate uses current prefix tokens, cache warmth, cache lifetime, and the target model's cache-write/input price. Compaction resets the cache-warmth assumption.

## Change control

Increment the policy version when a rule changes. Keep this document and `policy/policy.json` aligned. Engine code may advise; policy code has final authority.
