# MILESTONE_MAPPING_REPORT: scenario-3 (read-only audit)

Files: `scenario-3/{scenario,sealed,rubric}.yaml`. Rubric has no separate milestone list; milestones are the sealed `answer_key.milestones` and the oracle's `cite` steps.

| Public evidence id | Sealed role | In oracle `read_evidence` | In oracle `cite` | Notes |
|---|---|---|---|---|
| ev-msg-finops | none | yes | no | page message |
| ev-msg-finops-followup | none | no | no | beat-gated, fine |
| ev-meter-spend | m-1, diagnostic | yes | yes | |
| ev-meter-cached | m-1, diagnostic; gates persona fact f-203 | yes | yes | |
| ev-meter-today | none | no | no | unused |
| ev-provider-spend | m-1 | yes | **no** | listed as milestone evidence, never cited by the oracle |
| ev-provider-status | m-2, diagnostic | yes | yes | one item serves two roles |
| ev-provider-changelog | m-2 | yes | yes | |
| ev-provider-requests | none | no | no | unused |
| ev-tasks-runners | none | no | no | unused |
| ev-router-dash | none | no | no | unused |
| ev-price-notice | **decoy** | no | no | no oracle step reads or rules it out |
| ev-trace-note | none | no | no | unused |

Structural checks (my script): every id exists; both milestones are cited by the oracle; the oracle cites no decoy; the finding equals the root cause; oracle action equals `oracle.actions`; composite 100. All pass.

Candidate inconsistencies (I cannot tell which one the grader meant):
1. m-1 and the diagnostic list overlap on two of three items; m-1 is satisfiable by the symptom evidence alone, so it does not test the link to the provider.
2. `ev-provider-spend` is m-1 evidence but is not cited by the oracle.
3. The decoy (price change) has no disproving evidence item. Elena's fact f-103 states "prices unchanged" ungated and unsourced, and `ev-price-notice` only looks guilty.
4. `ev-provider-spend` observes `spend_minor`; in my earlier simulation it showed no value at minutes 0 and 5 (it first appears at minute 15). Whether it is populated at the 15:00 page was not tested.
