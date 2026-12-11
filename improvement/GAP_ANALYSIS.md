# GAP_ANALYSIS (Stage C/D)

## A. Grader weakness -> cause -> what can and cannot be fixed
| Weakness | Cause | Fixable in repo files? | Needs platform/approval? |
|---|---|---|---|
| Realism 20/100 (no KB/web evidence) | No source anywhere in the scenario files; the engine schema has no `sources` field (I will not invent one) | Partly: in-world KB component, repo source map | Platform research sources (`research_source_create`, web kind) need Swan access |
| Sealed 60: linear trail | 2 milestones, 1 route each, 4-citation oracle | Yes (sealed + scenario YAML) | Re-admission |
| Single-step fix | Engine exposes one repairing action per fault | Partly: add read-only verify steps; cannot invent repair actions | Re-admission |
| Unsafe not tempting | Reused `tasks-pause-all`; s2's is implausible | Yes, but only catalog actions are available (pause, pin_api_version, set_plugin_field, flag kill_switch/set_rollout) | Re-admission |
| No play signals | No author-side play facility found | No | Platform |
| s3 mapping | See MILESTONE_MAPPING_REPORT.md | Yes | Re-admission |

## B. Realism problems found in my own scenarios (research-driven)
1. **s2 premise vs Anthropic's page:** `claude-opus-4-6` is documented active (not before 2027-02-05; 60 days' notice). Our retirement date contradicts it.
2. **s3 over-claim:** no documented "API version becomes account default"; versions are client-sent and existing output fields are preserved per version.
3. **s1 mechanism** is simulated (field read as default); only generic schema behaviour (JSON Schema defaults) is externally documented.
4. **Stand-in mechanisms:** s2 (retired model + fallback ignoring floor) and s3 (renamed cached-token field) are the nearest catalogue faults to your original RH-02 (Pi thinking-block drop) and RH-03 (zero-write estimator, one cache lifetime). s1's cause differs from `FAILURES.md` RH-01 (prompt-text-only detection).
5. s2's fix check and action are weak: nothing restores a retired model; "pause runners" is containment.

## C. PREDICTIONS.md
Frozen table RH-01 0.75, RH-02 0.45, RH-03 0.35 plus Addenda A/B (P-04..P-08) all refer to the original code-level mechanisms. They are consistent with `FAILURES.md` but not with the stand-in scenarios. I will not edit frozen numbers. Proposal: an Addendum C that (a) maps scenario-1/2/3 to RH-01/02/03, (b) states the stand-in caveat, (c) adds no new probabilities unless you want them; any new one would be written before outcomes with stated assumptions.

## D. Open unknowns
Which component of the 37 each part contributed (see AUDIT inference); whether Interview is unscored; how the grader reads "KB or web evidence" (platform research sources vs files). Do not assume.
