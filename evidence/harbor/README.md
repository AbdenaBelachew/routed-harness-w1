# Harbor smoke run, 2026-12-11 (LOCAL smoke task, NOT a held-out task)

Task: `harbor/smoke/rh-smoke` (write one file). Agent: `routed_pi:RoutedPi` on Harbor 0.28.0, Pi 1.8.0, `google/gemini-3.8-flash`, free-pool policy.
Files: `harbor-smoke-2026-12-11.trace.jsonl` (the first `router_loaded` line is from an earlier attempt of the same day that failed with "No API key found for google", before the key was passed through agent env).

Observed:
- Extension loaded from `/opt/routed-harness/src/index.js` via the `--extension` flag; policy `0.3.0-free` (at that time); `outDir=/out` writable; trace reached the host through the mount.
- Verifier reward 1.0 (file written) - but the trial ended in `AgentTimeoutError` (600 s): Gemini calls took 75-212 s each in that run.
- Harbor-reported totals: 31,162 input tokens, 11,185 cache tokens, cost_usd 0.0245 (Pi-computed from catalog rates; free tier, not billed).
- Gemini reported real `cacheRead` on later turns (1066, 1185, 3322, 5612 tokens). Earlier short runs reported 0 (CLAIMS C22).
- Router proposed the economy model (Nemotron) on 5 turns; `setModel` failed each time (`failed_no_auth`: no NVIDIA key in the container); it stayed on Gemini. Fail-safe behaviour, but it retried every turn.
- No receipt was written in this run: the agent was killed before `agent_settled`. Fixed afterwards (receipt now rewritten after every call); the fix is covered by a unit test but was NOT re-run under Harbor.

Not shown: a completed switch under Harbor, a receipt from Harbor, a held-out task, any pass rate.

---
# Harbor smoke with `skip_install` (2026-12-12) - fix for the nvm/GitHub install failure

Config: agent option `skip_install: true`; task image `harbor/smoke/rh-smoke/environment/Dockerfile` extends `routed-harness:0.2.0` (Node 26, Pi 1.8.0 from the lockfile, extension). No nvm/GitHub download happened; total job runtime was 51-54 s.

1. **Gemini start** (`harbor-skipinstall-gemini-429-*.trace.jsonl`): setup completed, Pi launched, extension loaded (`router_loaded`, `outDirWritable:true`), then the only model call failed with **HTTP 429** - Gemini free tier limit of 20 requests/day for `gemini-3.8-flash` (used up by earlier runs). Reward 0, 0 Harbor exceptions. This is a provider quota result, not a harness result.
2. **NVIDIA start** (`harbor-skipinstall-nvidia-*.trace.jsonl`, `*.receipt.json`): model `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`. 1 trial, 0 exceptions, reward 1.0. Verifier required `/app` to contain exactly `hello.txt` == `routed`. 2 completed calls (3,226 in / 101 out; Pi-computed cost null in Harbor's result), receipt written with `final:true` (first confirmation of the receipt fix under Harbor). Neither API key value nor any key-shaped string appears in the job, trace or receipt files (scanned).

Not shown: a Gemini -> NVIDIA switch under Harbor (Gemini quota exhausted), a sensitive-path run under Harbor, any held-out task.
