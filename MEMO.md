# Memo to Copperline's VP of Engineering (interim)

**Status: no routing recommendation yet.** No A/B/Best held-out run exists, so there are no savings or pass-rate numbers, and none are implied.

**What exists.** A Pi extension (policy v0.2.0) in which a swappable engine (deterministic rules, or an optional hosted LLM with rules fallback) only *advises* a tier. A separate policy file and module decide: allow-list, complete prices (a missing price makes a model ineligible, never free), task cost ceiling, a `frontier` floor for `payments/`, `auth/`, `security/` (task text cannot lower it; fail-closed), one-tier step-down, step-up only on two independent signals. Every decision is written to JSONL with the reason, estimated and actual cost recorded separately, and an end-of-task receipt carries a pinned-model *estimate* labelled as such. `/route off` and `/route pin` stop automatic switching.

**Key design decisions.** (1) Policy has final authority over engine advice. (2) A switch always prices a cold cache on the target model; compaction also marks cache cold. (3) The plugin never rewrites Pi's conversation. (4) Latency target is advisory only.

**What we know and don't.** Verified: 58 tests pass on host and in Docker; real Pi 1.8.0 loads the extension in a read-only, non-root container; an invalid-key call is handled without crashing. Not verified: any live switch, cache behaviour or cost (providers returned no credits). Three failure scenarios are documented (`FAILURES.md`); formal admission is pending. Known open risks: Pi drops prior-model thinking blocks on a model change (reproduced at function level), Anthropic 1-hour cache retention is not modelled, and bash-mediated edits to sensitive paths are not blocked on the first call.

**Next:** fund one key per provider, run the live checks in `KNOWN_GAPS.md` #14, then A/B/Best on the shared held-out tasks before recommending anything.
