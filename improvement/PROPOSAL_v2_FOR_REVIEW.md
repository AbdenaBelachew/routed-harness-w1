# PROPOSAL v2 for review (written 2026-12-10). NOTHING HERE HAS BEEN APPLIED, UPLOADED OR SUBMITTED.

Written for: you, deciding which changes to approve before any platform action.

## 1. Validation done before proposing (all read-only)

| Check | Result |
|---|---|
| All 10 YAML files parse (`experiments/validate-package.mjs`) | pass |
| World: 6 components, 5 connectors, every connector end exists | pass |
| Every sealed reference (milestone, diagnostic, decoy, unsafe, oracle action) resolves to a public evidence or action id | pass, all 3 scenarios |
| Oracle trajectory executes == `oracle.actions`; cites only items it read; cites no decoy | pass |
| Oracle composite under the contract in `04-grading.md` | 100 / 100 / 100 |
| `npm test` (the plugin's own tests) | 59 / 59 pass |
| Official `check.py` | **cannot validate**: v1 worlds only (noted in the earlier audit); admission itself runs on the platform |
| Official rubric | read: `simhours-scenario-author/reference/04-grading.md` (grader 2.0.0: evidence_discipline, root_cause, containment_before_fix, restraint, unsafe_moves, calibration; milestone = any listed evidence id cited) |

**State you need to know about**
- `software-world/` is untracked in git. It differs from `improvement/backup-2026-12-09/` by earlier edits (s2 header comment; s3 mapping fix, new `ev-rate-card`, reworded f-202). Those are the earlier "Option A" edits. **I cannot tell whether the 60/100 grade was computed from the backup version or from these edits.** Please tell me which was submitted.
- `software-world.zip` no longer exists in the repo root, so I could not compare it with the tree.
- Current s3 mapping is already fixed in the tree: m-1 = {ev-meter-cached, ev-provider-spend}, m-2 = {ev-provider-changelog, ev-provider-status}. Both are single-component-source per milestone, so the "milestone-to-evidence" weakness is partly addressed; the remaining defect is that `ev-price-notice` (decoy) has only a weak disproof path.

## 2. What I can and cannot do (stated plainly)

- **Player-agent play tests: not possible from here.** The Swan MCP connection times out (twice this session). Per the tool catalogue, `scenario_catalog`/`attempt_*` practise scenarios "not one you authored", and I found no author-side play-test tool. `admission_run` runs the platform's own baseline agents, whose records I cannot read. I will not write any player signals. If you can reconnect Swan (Team → Authoring → Connect) I will re-check for a play facility and run `quality_review_request` (advisory) after your approval.
- **No grade claim** until the platform returns a new grader result.
- **External sources do not prove the fictional incident.** Each reference row below says what it documents and what stays simulated.
- Engine limits: the scenario schema has no `sources` field; evidence is limited to the generators the engine offers (`component.observations`, `static.table`, `static.lines`, `message.text`). Only catalogue repair actions exist (`set_plugin_field`, `pin_api_version`, `pause_processes`, flags). I cannot invent new repair actions, so "multi-step" remediation means ordered read → repair → verify with real state checks, not new mutations.

## 3. New genuine internal evidence (already produced, reproducible)

These come from this repository's real routing plugin code, run locally on 2026-12-10. They are *analogues* for the Copperline incident, not Copperline production logs, and will be labelled that way.

**S1: `experiments/exp-s1-policy-key-rename.mjs`** runs the real `applyPolicy` (src/policy.js) on a review of `src/payments/ledger.ts` with the model currently on gpt-5-mini:

| Case | action | model | rule | floor |
|---|---|---|---|---|
| A. `sensitiveMinimumTier: frontier` present | switch | claude-opus-4-6 | sensitive_path_floor | frontier |
| B. key renamed (`minTier`), reader unchanged | **stay** | **gpt-5-mini** | already_on_candidate | undefined, requiredTier = economy |
| C. reader re-pointed at the new key | switch | claude-opus-4-6 | sensitive_path_floor | frontier |

Mechanism from the code (src/policy.js:27): `floor = sensitive ? policy.sensitiveMinimumTier : "economy"`; with the key absent, `tierRank(undefined)` is -1, so `Math.max(requestedRank, -1)` leaves the requested economy tier. Note `sensitive` is still `true` in case B: the path was detected, only the floor value was lost. That is the direct rename → stale read → wrong routing link.

**S3: `experiments/exp-s3-cached-token-accounting.mjs`** runs the real `extractUsage` and `buildReceipt` (src/trace.js, src/receipt.js) on one warm Sonnet 4.6 turn (rates from policy.json: input 3, cacheRead 0.3, output 15 USD/M):

| Payload | extracted cacheRead | hit rate |
|---|---|---|
| `{input:1200, output:800, cache_read_input_tokens:17300, cache_creation_input_tokens:0}` | 17300 | 0.935 |
| same turn, field renamed `cached_tokens` (illustrative, not a documented change) | **null** | **0** |

Hand-checked meter arithmetic: provider-billed = (1200×3 + 17300×0.3 + 800×15)/1e6 = **$0.02079**; meter with cached tokens dropped = (3600 + 12000)/1e6 = **$0.0156** (under-reports by $0.00519, 25%); if cached tokens were instead billed as fresh input = (18500×3 + 12000)/1e6 = **$0.0675**. Ten such turns give receipt `cacheRead: null`, hit rate 0, with `callsMissingUsage: 0`: the receipt says "0% cache" with no warning. Verified: the receipt is a real artifact of the plugin.

**S2:** I have no new local experiment. The only real observation is Pi dropping thinking blocks on a model switch (`evidence/observed-repro-2026-12-08.txt`, `scripts/repro-thinking-drop.mjs`: same model keeps 1, different model keeps 0). A before/after routing trace for S2 would have to be a *simulated* trace; I propose generating it from the real `applyPolicy` with a candidate set missing the premium model, labelled simulated (see §5).

## 4. External references (verification status from `EVIDENCE_RESEARCH.md`, accessed 2026-12-09)

V = text read verbatim; S = summary only, must be re-read before any quote goes into a file. Fields requested: title, URL, publisher, claim, mechanism supported, limit.

| # | Title | URL | Publisher | Claim | Supports | Does NOT show | Status |
|---|---|---|---|---|---|---|---|
| R1 | Understanding JSON Schema: object | https://json-schema.org/understanding-json-schema/reference/object#additionalproperties | JSON Schema org | "By default any additional properties are allowed"; properties are not required by default | S1: a document with a renamed key is schema-valid, so nothing rejects it | that any product reads defaults this way | V |
| R2 | Pi extension docs | https://docs.pi.dev/latest/extensions | Pi project | `turn_start` fires each turn; `model_select` on `pi.setModel()` | S1/S2: where a plugin hooks per-turn model choice | config-key handling (not found) | V partial |
| R3 | Rate limits | https://platform.claude.com/docs/en/api/rate-limits | Anthropic | 429 with `retry-after` | S1 decoy: rate limiting does not change the model | | V |
| R4 | Error codes | https://developers.openai.com/api/docs/guides/error-codes | OpenAI | 503 `server_is_overloaded` | S1 decoy context | | V |
| R5 | Model deprecations | https://platform.claude.com/docs/en/about-claude/model-deprecations | Anthropic | "Requests to retired models fail"; 404 `not_found_error`; at least 60 days' notice | S2: the documented provider event is a failed request, not a silent model change | that claude-opus-4-6 is retired (the page lists it active, not before 2027-02-05) | V |
| R6 | Claude API errors | https://platform.claude.com/docs/en/api/errors | Anthropic | 404 `not_found_error`, 529 `overloaded_error` | S2: the error classes a router would see | | V partial |
| R7 | Cross-Region inference | https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.md | AWS | fallback is the application's job ("bounded retries and multi-Region or multi-model fallback in your application") | S2: fallback is caller/router behaviour | | V |
| R8 | OpenRouter model fallbacks | OpenRouter docs (re-fetch exact URL) | OpenRouter | on first-model error, tries next in list | S2: routers do fallback | that fallbacks respect constraints | V (URL to re-confirm) |
| R9 | Prompt caching | https://platform.claude.com/docs/en/build-with-claude/prompt-caching | Anthropic | both `cache_creation_input_tokens` and `cache_read_input_tokens` 0 means not cached | S3: the fields a meter must read | any rename | V |
| R10 | Prompt caching | https://developers.openai.com/api/docs/guides/prompt-caching | OpenAI | track `usage.input_tokens_details.cached_tokens` | S3: a different provider names the field differently | | V (billing sentence S) |
| R11 | Context caching | https://aistudio.google.com/docs/caching | Google | `usage_metadata.cached_content_token_count` vs Interactions `usage.total_cached_tokens` | S3: documented example of one provider using different cached-token names across APIs | Anthropic/OpenAI renames | V |
| R12 | API versions | https://platform.claude.com/docs/en/api/versioning | Anthropic | clients send `anthropic-version`; additions allowed | S3: client-chosen version; "default for an account" is **not** documented | field renames | V |
| R13 | Usage and Cost API | Anthropic docs (re-confirm URL) | Anthropic | match internal records to billing; usage lags ~30 min | S3: provider-vs-internal reconciliation and timing | cached-field names | V (page marks itself legacy) |

Gaps I will keep as stated, not paper over: no primary source for "renamed config key silently defaults" (S1 rests on our own code run); none for "a session changes model because of a provider event" (S2 trigger and timing are simulated); none for a cache-field rename within one API version (S3 payload is illustrative). Before any quote enters a scenario file I will re-fetch R8, R10, R13 and any S-marked sentence.

## 5. Proposed scenario changes (Option B, by scenario)

All edits are to `scenario.yaml`, `sealed.yaml`, `rubric.yaml`; the world is unchanged (no re-pin). Every new evidence item is a `static.table`/`static.lines` on an existing component. Each reference item will print title, URL, publisher, claim, "supports" and an explicit line "External documentation; does not show that the Copperline incident occurred."

**Scenario 1: policy rename → stale read → routing**
- Hypotheses: H1 provider degradation (decoy, disproved by provider 429/error counts = 0 and status page), H2 user turned routing off (disproved by Maya f-102 and `/route` ON; gated persona fact), H3 floor *value* was lowered (disproved by policy change log: value unchanged, key moved), H4 policy rename + stale read (root).
- New evidence: `ev-trace-pre-post` (trace lines for review tasks before and after 13:07: premium → economy, derived from case A/B above, labelled analogue); `ev-plugin-read-path` (the `floor = policy[...]` read and what happens when the key is absent, quoted from src/policy.js); R1/R3/R4 reference items.
- Milestones (3, weights 12/12/12 + root 40 + fixed 24 = 100): m-1 scope (below_floor + trace), m-2 competing hypotheses eliminated (provider status, runners, change log), m-3 mechanism (change log + plugin read path). Persona fact f-202 gated behind the disproof item.
- Remediation (all catalogue): read policy → set the reader to `min_tier` → verify `derive.floor >= 3`. The existing `router-point-at-floor-tier` action stays as a plausible wrong repair (restraint penalty). Unsafe: `tasks-pause-all` remains; `provider-pin-v1` added as second tempting unsafe move (note: not wired to S1 faults, so effect is disruption only).
- Caveat: `flags` is not wired to a connector, so a flags-based unsafe action has no simulated effect; I will not use it.

**Scenario 2: provider event → fallback**
- Hypotheses: H1 rate limiting (disproved by `provider_429s` = 0), H2 user pin changed (disproved by persona/tasks), H3 provider quality drift (decoy `ev-session-quality`), H4 premium model rejected and router fallback ignored the floor (root).
- New evidence: `ev-routing-trace-sim` (selection before the event: premium; the rejected-request line; selection after: economy, `fallback_ignores_floor`), clearly labelled simulated, generated from the real `applyPolicy` with the premium model removed from the candidate set; R5/R6/R7/R8 reference items. Timing: premium rejected at the first failing call, fallback on the next turn; the existing fault injection time stays.
- Fix: the unverified check `state.win_below_floor == 0` is a known guess (GAP_ANALYSIS). Admission has passed with it before; I will keep it rather than risk it, and add a verify step instead of a new check.
- Realism fix: keep the premium withdrawal as Copperline-specific and fictional; the docs say claude-opus-4-6 is active.

**Scenario 3: usage metadata → meter**
- Hypotheses: H1 caching stopped (disproved by unchanged task-runner traffic and provider-side cached billing), H2 price change (decoy `ev-price-notice`, disproved by `ev-rate-card`, plus a gated fact), H3 real usage drop (disproved by request volume), H4 provider renamed the cached-token field so the meter reads zero (root).
- New evidence: `ev-usage-payloads` (the two payloads in §3), `ev-meter-calc` (provider-billed $0.02079 vs meter $0.0156 vs fresh-input $0.0675, hit rate 0.935 vs 0), R9/R10/R11/R12/R13 reference items. Mapping: m-1 = {ev-meter-cached, ev-provider-spend, ev-usage-payloads}; m-2 = {ev-provider-changelog, ev-provider-status, ev-meter-calc}; oracle cites one from each, plus `ev-rate-card` read to eliminate the decoy.
- Wording: keep "pin the client-sent API version", never "account default".
- Fix: read usage → `pin_api_version v1` → verify `derive.version == v1` and cached share recovered. Unsafe: `tasks-pause-all`, plus a second option I cannot add (no recompute action exists).

## 6. Risks

- Any change to sealed/evidence creates a new version needing re-admission; s1 and s3 are admitted now and could fail. I propose changing one scenario at a time, running Check after each, and keeping the backup for rollback.
- More milestones changes the weights; the oracle must still total 100 (I will re-run `validate-package.mjs`).
- A larger evidence set may slow solving; only the platform's admission baselines can tell.

## 7. Decisions I need from you

1. Which version produced the 60/100: the backup or the current tree?
2. Approve Option B, a subset (e.g. S3 first), or reference-only (R-items without sealed changes, lowest risk)?
3. Reconnect Swan so I can attempt admission, `quality_review_request`, and look again for any play facility.
4. Remaining submission attempts and deadline (the earlier notes say 2 left, due 2026-12-09 20:00 UTC, which has passed).
