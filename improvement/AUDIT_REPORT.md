# AUDIT_REPORT (Stage A/C, read-only; written 2026-12-09)

No original project file was edited. This folder (`improvement/`) is new.

## 1. Architecture
- World `software/copperline-routing@1.0.0` (platform id `software/abdiolbelachew-copperline-routing`): 6 components. `tasks` (task-runner), `router` (model-router), `provider` (llm-provider), `meter` (usage-meter), `flags` (feature-flag-service, **not wired to any connector**), `decision-trace` (builtin message_log). Props set: model names and prices (minor units/M: 25 / 300 / 500).
- Scenarios (folders `scenario-1..3`; ids equal folder names, required by the importer):

| Folder | Title | Planted fault (sealed) | Fix check | Oracle action |
|---|---|---|---|---|
| scenario-1 | The floor that stopped applying | router / `policy_field_renamed` | `router derive.floor >= 3` | `router-point-at-min-tier` |
| scenario-2 | The model that changed mid-task | provider `model_retired` + router `fallback_ignores_floor` (root = router) | `router state.win_below_floor == 0` (unverified guess; see GAP) | `tasks-pause-runners` |
| scenario-3 | The cache that reads zero | provider / `usage_fields_renamed` | `provider derive.version == v1` | `provider-pin-v1` |

## 2. Status (as you reported)
All three admitted, sealed halves complete, world compiles, software domain, observability, 6/6 components. Overall grade 37/100.
- Platform checklist from `project_status` (2026-12-09): submissions left 2, due 2026-12-09 20:00 UTC.
- The project's rubric (from `project_status` template, verbatim weights): Realism 35%, Sealed half 25%, Predictions 15%, Interview 25%, 5 points each.
- **Inference, not a platform statement:** 0.35x20 + 0.25x60 = 22. The remaining 15 points equal exactly Predictions at 100% with Interview at 0. The Interview (25%) may be unscored; I cannot confirm. If true, realism and sealed gains are capped at the points available there.

## 3. Inventory (existing, unchanged)
`software-world/{world.yaml, scenarios/scenario-{1,2,3}/{scenario,sealed,rubric}.yaml}`, `software-world.zip` (10 entries, forward-slash paths), repo docs (`FAILURES.md`, `KNOWN_GAPS.md`, `PREDICTIONS.md`, `DESIGN.md`, `POLICY.md`, `README.md`, `interim/{SOURCES,ADMISSION,SCENARIO_BLUEPRINTS}.md`, `interim/world/*`, `evidence/*`), 7 test files in `test/` (not re-run in this phase).
- `git status`: `software-world/` untracked. Sealed halves are not git-ignored.

## 4. Structure summary
- Public: brief template, 2 personas with cards, 11-13 evidence items (computed `component.observations` + static), 5 actions.
- Sealed: 1-2 faults, 2 milestones, diagnostic list, 1 decoy id, 1 unsafe action, 0-1 fix check, 1-action oracle.
- Rubric: weights {20,40,20,0,20,15} (s2 now identical), penalties {decoy 1000, restraint 2500, unsafe 5000} bp, close entry, ~17-step oracle trajectory. Composite max = milestones x w + root + contained(if check) + fixed = 100 in all three (`weights` is not a sum).

## 5. Weaknesses mapped to exact identifiers
| Grader weakness | Where |
|---|---|
| No KB/web evidence | No source field exists in any scenario file; sources live only in `interim/SOURCES.md` and are not linked to the scenarios. |
| Linear trail | Oracle reads then cites 4 items per scenario. Unread by oracle: s1 `ev-meter-spend ev-trace-note ev-provider-notice`; s2 `ev-meter-spend ev-flags-log ev-session-quality`; s3 `ev-meter-today ev-provider-requests ev-tasks-runners ev-router-dash ev-price-notice ev-trace-note`. |
| One-step fix | `oracle.actions` has 1 action in all three. |
| Unsafe not tempting | s1 `tasks-pause-all`; s2 `router-point-at-min-tier` (implausible); s3 `tasks-pause-all`. |
| No play signals | See PLAYER_AGENT_TEST_REPORT.md. |
| s3 mapping | See MILESTONE_MAPPING_REPORT.md. |

## 6. Risks of modifying admitted scenarios
- Any sealed/evidence/world change creates a new version and needs admission again (not run without approval). s1 and s3 pass today.
- scenario-2 passed only after guessed checks; the mechanism is a stand-in (see GAP_ANALYSIS).
- Adding a component (e.g. a knowledge base) changes the world version and re-pins all three scenarios.
- `flags` is unconnected: an unsafe action on it has no simulated effect.

## 7. Official documentation found
Read: simhours-scenario-author (SKILL, 01-authoring-guide, 02-scenario-files, 04-grading, catalog.json, templates, check.py/pack.py), simhours-world-author (SKILL, templates), Swan MCP schemas and tool list. **Not found:** a documented regrade procedure for a trainee project, an official "player-agent play test" procedure for the author's own scenarios. `check.py` only supports v1 worlds, so it cannot validate these v2 scenarios.
