# Memo to Copperline's VP of Engineering (interim)

**Status: no routing recommendation yet.** No A/B/Best held-out run exists, so there are no savings or pass-rate numbers, and none are implied.

**What exists.** A Pi extension (package v0.2.0; base policy v0.2.0; free-route policy v0.3.0-free) in which a swappable engine (deterministic rules, or an optional hosted LLM with rules fallback) only *advises* a tier. A separate policy file and module decide: allow-list, complete prices (a missing price makes a model ineligible, never free), task cost ceiling, a `frontier` floor for `payments/`, `auth/`, `security/` (task text cannot lower it; fail-closed), one-tier step-down, step-up only on two independent signals. Every decision is written to JSONL with the reason, estimated and actual cost recorded separately, and an end-of-task receipt carries a pinned-model *estimate* labelled as such. `/route off` and `/route pin` stop automatic switching.

**Key design decisions.** (1) Policy has final authority over engine advice. (2) A switch always prices a cold cache on the target model; compaction also marks cache cold. (3) The plugin never rewrites Pi's conversation. (4) Latency target is advisory only.

**What we know and don't.** Verified: 92 host tests pass; real Pi 1.8.0 provider calls capture usage; and a local Harbor smoke completed a Gemini-to-NVIDIA switch, five calls, and a final receipt. The Docker suite has not been rerun after the latest receipt fix. The smoke's provider cache reads were zero; cache effectiveness and actual savings are not established. Three failure scenarios are documented (`FAILURES.md`); formal admission is pending. Known open risks: cross-provider tool-history switching can fail with a missing `thought_signature`; cache warmth can differ from provider-reported cache reads; child-session execution is not implemented; and the bash sensitive-path guard remains heuristic and bypassable.

**Next:** fund one key per provider, run the live checks in `KNOWN_GAPS.md` #14, then A/B/Best on the shared held-out tasks before recommending anything.
