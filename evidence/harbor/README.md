# Harbor smoke run, 2026-12-11 (LOCAL smoke task, NOT a held-out task)

Task: `harbor/smoke/rh-smoke` (write one file). Agent: `routed_pi:RoutedPi` on Harbor 0.28.0, Pi 1.8.0, `google/gemini-3.8-flash`, free-pool policy.
Files: `harbor-smoke-2026-12-11.trace.jsonl` (the first `router_loaded` line is from an earlier attempt of the same day that failed with "No API key found for google", before the key was passed through agent env).

Observed:
- Extension loaded from `/opt/routed-harness/src/index.js` via the `--extension` flag; policy `0.3.0-free`; `outDir=/out` writable; trace reached the host through the mount.
- Verifier reward 1.0 (file written) - but the trial ended in `AgentTimeoutError` (600 s): Gemini calls took 75-212 s each in that run.
- Harbor-reported totals: 31,162 input tokens, 11,185 cache tokens, cost_usd 0.0245 (Pi-computed from catalog rates; free tier, not billed).
- Gemini reported real `cacheRead` on later turns (1066, 1185, 3322, 5612 tokens). Earlier short runs reported 0 (CLAIMS C22).
- Router proposed the economy model (Nemotron) on 5 turns; `setModel` failed each time (`failed_no_auth`: no NVIDIA key in the container); it stayed on Gemini. Fail-safe behaviour, but it retried every turn.
- No receipt was written in this run: the agent was killed before `agent_settled`. Fixed afterwards (receipt now rewritten after every call); the fix is covered by a unit test but was NOT re-run under Harbor.

Not shown: a completed switch under Harbor, a receipt from Harbor, a held-out task, any pass rate.
