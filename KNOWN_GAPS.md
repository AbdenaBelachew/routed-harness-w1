# Known gaps

1. Model pool and real provider prices are not configured; the required two-provider pool and >=3x price ratio are not demonstrated.
2. The LLM decision engine is an optional OpenAI-compatible endpoint and has not been security- or quality-validated.
3. Fresh-context sub-task spec construction exists, but child-agent execution is not integrated yet.
4. Provider cache usage field mappings and cost semantics need provider-by-provider validation.
5. The pinned-frontier cost estimate is not implemented in the receipt yet.
6. `pi.setModel()` taking effect on the next request during an active multi-turn run has not yet been experimentally verified on the pinned Pi version.
7. Harbor's Pi adapter command, extension discovery path and plugin loading have not yet been demonstrated in a Harbor run.
8. No Sim Hours world has been imported and no Admission checks have been run; scenario blueprints are drafts only.
9. No shared held-out SWE-rebench task IDs or A/B/Best results are available yet.
10. Sensitive-path detection currently checks the latest user request text, not the actual paths accessed or modified by tools.
11. The cache-warm lifetime is currently one global policy value rather than a per-provider/per-model value.
12. The trace writer uses one pending-decision slot and only flushes on an assistant `message_end`; error/abort paths may leave a decision unrecorded.
13. The receipt's cache-hit calculation and reported usage aggregation have not been validated against provider-specific semantics.
14. The policy describes a latency target and one-tier step-down, but those behaviors are not fully enforced by the current implementation.
15. The policy and index can select a candidate before all policy validation is complete; candidate selection and switch-cost estimation must be made a single shared operation.
16. Task outcomes are not yet joined from Harbor results into decision traces.
17. No evidence yet demonstrates extension loading in a Harbor Pi run or proves the plugin's own startup marker in the raw Harbor output.
18. Local tests are only unit tests for the starter modules; they do not constitute Pi integration, Harbor smoke tests, or benchmark evidence.
