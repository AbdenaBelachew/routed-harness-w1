# Known gaps (updated for policy v0.2.0)

## Closed since the starter
- Real two-provider pool with catalog prices and ≥3× ratio (see POLICY.md).
- Per-model cache lifetime and write-premium semantics; `cacheWrite: 0` no longer priced as free.
- Policy: tool-observed + segment-normalised sensitive paths, fail-closed `blocked`, one-tier step-down, single candidate priced once.
- LLM engine: timeout, retry/429, schema validation, rules fallback.
- Trace: per-turn decision with flush on turn start/settle, sessionId, redaction; receipt with model mix and labelled pinned-model estimate.
- Docker: non-root, read-only rootfs, caps dropped, no source/socket/home mounts.

## Open
1. **No live model completion and no live routing switch.** Two real Pi 1.8.0 sessions (OpenAI, Anthropic) loaded the extension, passed the startup model/price check, made a routing decision and wrote a trace + receipt (`evidence/pi-smoke-*`), but both providers returned "no credits" (HTTP 400/billing), so no usage, cache or cost figures were observed and no `setModel` switch ran live (only against a mocked Pi).
2. `pi.setModel()` timing during an active multi-turn run (next request vs. current) is unverified on 1.8.0; the plugin only switches at `turn_start`.
3. Pi's `transformMessages()` drops prior-model `thinking` blocks on a model change (read from source, not experimentally observed); the plugin does not mitigate it beyond cost gating.
4. Sub-task routing: `buildSubtaskSpec` builds an isolated spec, but **no child Pi session is launched**. Not claimed.
5. `agent_settled` receipt cannot see Harbor task outcome; outcome join is not implemented (`taskOutcome` is always null in traces).
6. Pinned-model cost in the receipt re-prices actual tokens at the pinned model's rates assuming the same cache split — an estimate.
7. Anthropic 1-hour cache (2× write) is not modelled; the plugin assumes the 5-minute default retention.
8. OpenAI cache lifetime is not in the Pi catalog (unknown); policy default 300 s is an assumption.
9. Harbor Pi adapter loading of the extension is unproven; no held-out IDs supplied (HELDOUT.md pending); no A/B/Best results exist.
10. Sim Hours Import & check has not been run (interim/ADMISSION.md = PENDING).
11. Context-window difference between models is not checked before a switch (all three configured windows ≥ 400k).
12. Latency target is advisory only.

## Added by the 2026-12-08 audit
13. **Bash guard is a heuristic (partly mitigated 2026-12-11).** Observed live: a `nemotron` session blocked on `write` to `payments/` worked around it with `bash` (`mkdir -p` + `echo > …`). The guard now also blocks mutating shell commands (redirects, tee, mv/cp/rm/touch/mkdir, `sed -i`, `git apply/checkout/restore`, `python -c`/`node -e` …) that mention a sensitive path while the model is under-tier; re-run live and all bash attempts were blocked (`evidence/live/free-sensitive-after-bash-guard.*`). Still bypassable: a script file written elsewhere then executed, encoded commands, symlinks, or a path built at run time. It is a speed bump, not a sandbox.
14. **Live checks NOT RUN** for: sensitive step-up, manual pin, routing-off, `/route` output, switch, cache and cost figures (all need a funded provider key; `pi -p "/route status"` with no key prints only Pi's "No models available"). They are covered only by mocked-Pi tests.
15. `npm test` on the host reports 59 because it also loads `test/helpers.js`; the Docker run (`node --test test/`) reports 58. There are 58 real tests.
16. Scenario incidents in `interim/world/` are reconstructions; only the mechanisms listed in `FAILURES.md` were reproduced. Sim Hours `Import & check` still NOT RUN.
17. Item 1 above also applies to older `evidence/pi-smoke-*` receipts: they show usage `0` for a failed call, written by an earlier receipt version; current code writes `null` (observed 2026-12-08).
18. `.env` on this machine holds real keys (ignored by git, excluded by `.dockerignore`, never passed to the container by us). It must stay out of any commit; `NVIDIA_API_KEY` is read by nothing in this repo.
19. **OpenAI cache lifetime is known now but not modelled.** Official docs (2026-12-09): `in_memory` ~5–10 min up to 1 h; non-ZDR orgs default to `24h`. The policy still uses a 300 s default for `gpt-5-mini`, so the plugin can call a warm OpenAI cache cold (overestimates the cost of staying). Org ZDR status is unknown.
20. **SOURCES.md Observation B/1 (`setModel` timing via fauxProvider) has no retained script** and contradicts gap #2; treated as unverified.
21. **Live run status (2026-12-11).** Done live: Nemotron and Gemini ordinary calls with usage; fail-closed `write` block; bash bypass and fix; floor-forced switch Nemotron -> Gemini (same-turn effect) which then failed with HTTP 400 (#24). NOT run: a successful switch (no completed post-switch call), cache reads/writes (zero observed), cost ceiling live, pin and routing-off in a live session (`/route` cannot be driven with `-p`).
22. **Free-route prices are reference prices.** The NVIDIA trial endpoint is `$0` in Pi's catalog; `policy/policy.free.json` carries OpenRouter list prices (0.05/0.16) for the spread requirement and estimates. NVIDIA's trial terms/limits were not read. Gemini 3.8 Flash prices double on 2027-01-01 (1.50/7.50); the cache storage fee (0.50/M/hour) is not modelled; its cache lifetime is not documented on the pricing page.
23. A 2-tier pool needed a policy change: step-down is now one *available* tier (`src/policy.js`), tested in `test/free-policy.test.js`.
24. **Cross-provider switch mid tool-use can hard-fail (observed 2026-12-11).** Switching Nemotron -> Gemini 3.8 Flash after the history contained Nemotron's tool calls made Gemini return HTTP 400 (missing `thought_signature`). The plugin cannot repair Pi's request; the session then cannot finish the (sensitive) task: the floor forces a switch that Pi/provider rejects, and `write` stays blocked. Now recorded as `switchOutcome: switched_then_call_failed`. Options not yet implemented: refuse the switch when the history holds foreign tool calls and the target needs signatures; hand the work to a fresh-context sub-task (design level 2); upstream Pi fix. The Google docs mention a dummy signature for this case; **not verified here**.
25. Pi reports a computed cost for Gemini on the free tier (catalog rate × tokens); the receipt's "actual cost" is therefore Pi-computed, not billed, for that provider.
26. Estimator assumed a warm cache on later Gemini turns; provider reported zero cache reads (C22). The warm/cold assumption for Gemini is unverified (KNOWN_GAPS #19 family).
27. **No minimum-cacheable-length check.** Anthropic does not cache prompts below 4,096 tokens (Opus 4.6) / 1,024 (Sonnet 4.6) and returns no error; the estimator prices a cache read whenever it thinks the cache is warm. Possibly related to the unexplained zero cache reads on Gemini (#26). Not implemented.
28. **Thinking-level changes on `setModel` can also invalidate an Anthropic message cache** (docs: thinking-parameter changes invalidate cached messages). Not modelled; unobserved.
29. **Live results are single runs, not pass rates.** For the held-out phase, outcome-based grading and repeated isolated trials (pass^k) are needed; none run yet.
30. **Harbor integration (verified once, 2026-12-11, `evidence/harbor/`).** Harbor 0.28.0's Pi adapter has no option to load a project extension (read in `harbor/agents/installed/pi.py`); `harbor/routed_pi.py` adds `--extension` via the adapter's `build_cli_flags()` hook, and code/policy are bind-mounted read-only. One local smoke task: extension loaded, trace written to the mounted `/out`. Not shown: a Harbor-run receipt, a completed switch, any held-out task. Harbor does not forward provider keys to the container by itself; they must be listed in the agent `env` (`${VAR}` templates worked).
31. **Receipt was only written at `agent_settled`**, so a Harbor agent timeout (kill) left traces but no receipt. Fixed (receipt rewritten after every call, `final:false` until settled; unit-tested). Not yet re-run under Harbor.
32. **Receipt filename collided across tasks** (date+label only) so later tasks overwrote earlier receipts. Fixed: one file per session id. Harbor passes no task id; `taskId` stays null unless `ROUTER_TASK_ID` is set per run.
33. **Router proposes models it cannot call.** With no NVIDIA key in the container it proposed Nemotron on 5 consecutive turns and `setModel` failed each time (safe: stays on the current model, but it retries every turn). Candidate availability (auth) is not checked before proposing.
34. **Gemini free-tier latency can exceed the agent timeout** (75-212 s per call in the smoke run; task still solved, trial ended in `AgentTimeoutError`). Provider behaviour, not routing; relevant to any benchmark time budget. Gemini later reported real cache reads (up to 5,612 tokens), so C22's zero-read observation applied to short prompts; the minimum-size explanation (#27) remains unproven.
35. Smoke results must never be written to `RESULTS.md`; held-out IDs are still not supplied (`HELDOUT.md`).
36. **Harbor's stock Pi install is network-fragile.** It runs `curl .../nvm-sh/nvm/v0.40.2/install.sh | bash` (a git clone from GitHub) and `nvm install 22` in every trial; this failed with a GitHub TLS/clone error (observed 2026-12-12). Fixed for the smoke task: agent option `skip_install: true` plus a task image built on the project image (`harbor/smoke/rh-smoke/environment/Dockerfile`). Verified: smoke trial passed on NVIDIA (reward 1.0, 0 exceptions, `evidence/harbor/`). Harbor still sources `~/.nvm/nvm.sh` (read in `pi.py`), hence the inert shim. The image needs `routed-harness:0.2.0` built locally first. Building from Docker Hub bases was blocked by HTTP 429 on this machine.
37. **Gemini free-tier quota (20 requests/day for gemini-3.8-flash) was exhausted** on 2026-12-12; a Harbor trial starting on Gemini ended with HTTP 429 (reward 0). Gemini <-> NVIDIA switching under Harbor is therefore NOT verified; it was verified in plain Docker earlier (unit tests plus real-Pi runs) and in mocked tests. Re-run when the quota resets.

