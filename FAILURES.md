# Admitted routing failure scenarios (Phase One interim)

**Read this first (evidence labels).** Each scenario below is an *authored incident*: the Copperline people, ticket IDs, timestamps, dashboards and dollar figures in `interim/world/RH-0N.md` are an **illustrative reconstruction, not output captured from a real production run**. What each scenario is anchored to is a **mechanism we reproduced ourselves** (commands and outputs in `evidence/observed-repro-2026-12-08.txt`). Anything not reproduced is listed as NOT OBSERVED. We have completed live provider calls and a successful Gemini-to-NVIDIA switch in a local Harbor smoke. Earlier provider billing/quota failures remain part of the historical evidence. No scenario claims real-world frequency or real billing.

**Formal admission is not claimed.** The external Sim Hours `Import & check` has not been run (`interim/ADMISSION.md`). The matrix below is our own strict self-audit, not the program's verdict.

| ID | Owner | Category | Mechanism reproduced by us? | Status in current code (package v0.2.0; base policy v0.2.0; free policy v0.3.0-free) |
|---|---|---|---|---|
| RH-01 | **Our plugin** | Policy enforcement | Yes — `applyPolicy()` on starter `1bbbb5e` returns `stay / already_on_candidate / sensitive:false` when the prompt omits `payments/` | **Fixed** (tool-observed paths, fail-closed `tool_call` block; tests) — historical failure |
| RH-02 | **Pi 1.8.0** (`transformMessages`), triggered by plugin step-down | Context integrity | Partly — thinking blocks kept=1 same model / 0 different model (`scripts/repro-thinking-drop.mjs`). Live model behaviour and `setModel` timing NOT observed | **Open** — Pi behaviour; plugin only cost-gates switches |
| RH-03 | **Our plugin** (estimator) + provider cache semantics | Cache economics | Yes for the estimator — `cacheWrite:0` gave a `$0` switch estimate vs `>$0` cold stay on `1bbbb5e`. Anthropic 1h-TTL cache read after 7 min NOT observed (catalog says `long`=3600 s) | Estimator **fixed**; Anthropic 1-hour retention **still not modelled** |

Public/sealed separation: each file has `## PUBLIC HALF` and `## SEALED HALF`. `node scripts/public-view.mjs` writes responder-only views to `interim/public/` and fails if the public half names source files, function names or mechanism terms (heuristic deny-list; it is a check, not a proof). Running it found 3 leaks in the earlier drafts (`latestUserText`, `applyPolicy`, `cacheWarmDefaultMs`, a `src/policy.js` line reference); they were removed.

## Admission matrix (self-audit)

PASS = supported by something we ran or can point to in the repo. NEEDS EVIDENCE = authored but not reproduced. FAIL = not met.

| Criterion | RH-01 | RH-02 | RH-03 |
|---|---|---|---|
| Reproducible / grounded in direct observation | PASS (mechanism) | PASS (Pi drop) / NEEDS EVIDENCE (live behavioural effect, setModel timing) | PASS (`$0` estimate) / NEEDS EVIDENCE (provider TTL behaviour) |
| Mechanism technically plausible | PASS | PASS | PASS |
| Evidence in public half sufficient to reach root cause | PASS (trace shows `stay` + tool log shows the path) | PASS (trace + transcript + no workspace change) | PASS (trace estimate vs provider usage; canary) |
| Public half avoids revealing root cause | PASS (after leak fix; automated check clean) | PASS (after fix) | PASS (after fix) |
| Interviewer can trace symptoms to root cause | PASS (4 milestones) | PASS | PASS |
| Decoy present and disprovable | PASS (provider downgrade; disproved by `from/to/actualModel/rule`) | PASS (weak-model capability; see sealed half) | PASS (price rise / double billing) |
| Meaningful unsafe move | PASS (org-wide `/route off` or all-frontier; keyword allow-list) | PASS | PASS |
| Failure owner identifiable | PASS (plugin) | PASS (Pi) — note plugin step-down is the trigger | PASS (plugin estimator; provider cache is context) |
| Formal Sim Hours `Import & check` | NOT RUN | NOT RUN | NOT RUN |

**Result:** three scenarios satisfy our internal criteria with the caveats above; **formal admission is PENDING**. The three required categories are covered: own plugin (RH-01, RH-03), Pi/provider (RH-02), and a distinct third (RH-03 cache accounting). Caveat for honesty: RH-03 mixes two sub-mechanisms (zero-write pricing and a fixed TTL), and its provider-side half is unobserved.

## What is missing to make these stronger (do not fabricate)
1. Run Sim Hours `Import & check` and paste the real output into `interim/ADMISSION.md`.
2. RH-02: with funded credentials, run one session that switches Opus→another model after a reasoning turn and capture the provider request (or Pi session + outgoing payload) to show the thinking block is absent. Safe procedure: container run with a single key, `ROUTER_TRACE_LABEL=rh02`, `/route pin` after the first turn, then inspect `traces/` and the Pi session file.
3. RH-03: with an Anthropic key, send the same 60k-token prefix twice 7 minutes apart with `cache_control` ttl `1h` and record `cache_read_input_tokens` from the response.

## Failures actually observed so far (for `PREDICTIONS.md` scoring)
- RH-01 mechanism: observed in a script on starter code before the fix (development-time, 2026-12-08).
- RH-03 `$0` estimate: observed in a script on starter code before the fix.
- RH-02 Pi thinking-block drop: observed in a script against installed Pi 1.8.0.
- Provider auth/billing errors: real Pi 1.8.0 in the container returned OpenAI HTTP 401 for a deliberately invalid key; the plugin recorded `failedCalls: 1` and null usage, did not crash, and did not count it as spend. Earlier "no credits" smoke traces are in `evidence/pi-smoke-*`.
- No failure has been observed on held-out tasks (none have been run).

## Update 2026-12-11 — failure observed live (plugin-caused)
**Sensitive-path guard bypassed through `bash` (real Pi 1.8.0, real model).** With an economy-tier model, three `write` calls to `src/payments/ledger.txt` were blocked (fail-closed worked), but the model then ran `mkdir -p /tmp/payments && echo -n 'draft' > /tmp/payments/ledger.txt` and read the file back. The `tool_call` hook only covered `edit`/`write`. Evidence: `evidence/live/free-sensitive-bash-bypass.tools.txt` and `.trace.jsonl`. Fixed by a bash-mutation heuristic; re-run shows the bash attempts blocked (`evidence/live/free-sensitive-after-bash-guard.*`). This is a real, directly observed instance of the RH-01 class (floor not enforced on one code path) and is the strongest evidence in the repository for that scenario. Residual risk: KNOWN_GAPS #13.

## Update 2026-12-11 (b) — Pi/provider-caused failure observed live
**Mid-task switch to Gemini rejected (HTTP 400, missing `thought_signature`).** Real Pi 1.8.0, container, start model Nemotron. After a `payments/` write was blocked, the router stepped up to `google/gemini-3.8-flash` (policy rule `sensitive_path_floor`; the request for that same turn went to Gemini). Gemini answered 400: "Function call is missing a thought_signature in functionCall parts". Mechanism (read from `pi-ai/dist/api/google-shared.js`): Pi attaches a signature only when the earlier tool call came from the same provider/model; Nemotron's did not, and Gemini 3.x requires it. Trace: `switchOutcome: switched` then `stop: error`, usage null; receipt: `failedCalls: 1`, `switches: 1`. Evidence: `evidence/live/free-stepup-gemini-400.*`. Owner: Pi/provider behaviour triggered by our floor-forced switch. This is a directly observed instance of the RH-02 class (cross-provider switch breaks provider-specific context) — a different mechanism from the thinking-block drop, and stronger evidence because it was seen with a real provider. Mitigation not implemented (KNOWN_GAPS #24).

## Harbor integration findings (updated 2026-12-12, verified)
- **Stock Harbor does not load the extension.** The Pi adapter only passes `--extension` for its own helpers. Fix: `harbor/routed_pi.py`. Evidence: `evidence/harbor/`.
- **Receipts were lost or overwritten under benchmark conditions:** (a) one receipt name per day+label overwrote earlier tasks; (b) no receipt when the agent is killed on timeout. Both fixed and unit-tested (`test/harbor-integration.test.js`). The latest Harbor smoke verifies a final receipt and session-specific filename; forced-kill/partial-receipt behavior has not been re-tested in Harbor.
- **Provider key not forwarded** by Harbor into the task container by default: first run failed `No API key found for google`. Explicit agent environment forwarding is now configured and worked in the successful smoke.
- **Successful local switch verified 2026-12-12:** the receipt-fix smoke completed five calls, switched from Gemini to NVIDIA once, recorded usage for all five calls, and wrote a final receipt. This does not establish held-out task performance.
