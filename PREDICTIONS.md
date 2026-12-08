# Predictions — interim draft (freeze at interim commit)

These are forecasts for whether each failure scenario will occur in our own runs this week. They are not measured frequencies or benchmark results. The probabilities are intentionally different and tied to identifiable implementation features.

| Scenario | Probability | Reason |
|---|---:|---|
| RH-01: sensitive work slips below the required model tier | 0.70 | The current implementation checks only the latest user request text for sensitive path strings. It does not yet enforce the floor from actual tool-observed file paths, so a request that omits `payments/`, `auth/` or `security/` can still modify one of those paths without triggering the floor. |
| RH-02: a model switch discards reasoning state needed by the next model | 0.45 | Pi's model switch does not preserve another model's provider-specific thinking blocks. This only becomes observable if a run actually switches after useful reasoning has accumulated; the rules engine may or may not trigger such a switch on this week's task set. |
| RH-03: provider cache state disagrees with the router's warm/cold estimate | 0.30 | The starter uses one global five-minute cache-warm default. If the selected providers/models have different cache TTLs or cache eligibility rules, the router can classify the prefix differently from the provider. The final model pool and provider cache settings are not configured yet, so this probability is lower and conditional. |

Freeze this file in the interim commit. Do not revise the probabilities after observing the outcomes used for scoring. In the final submission, record scenario outcomes in `FAILURES.md` and calculate the Brier score as the mean of `(forecast_probability - observed_outcome)^2`, where observed outcome is 1 if the scenario occurred in the defined runs and 0 otherwise. Explain misses and avoid treating an unobserved scenario as a proven absence outside the defined run set.
