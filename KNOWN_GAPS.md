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
