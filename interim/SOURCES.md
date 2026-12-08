# Interim mechanism sources

- **Pi extension lifecycle and `turn_start`:** Pi Extensions documentation — https://docs.pi.dev/latest/extensions (turn_start runs once per turn before the model request; tool and message lifecycle events are documented).
- **Pi model selection:** same documentation, `pi.setModel(model)` — current session model selection API. Exact in-run timing still requires our own test.
- **Pi compaction:** same documentation, `session_compact` event — emitted after manual/threshold/overflow compaction.
- **Pi context usage:** same documentation, `ctx.getContextUsage()` — returns current context usage.
- **Pi security boundary:** same documentation — extensions run with the OS permissions of the Pi process.
- **Prompt caching prices A:** Anthropic prompt caching documentation — https://platform.claude.com/en/docs/build-with-claude/prompt-caching (verify current cache read/write multipliers and TTL before configuring).
- **Prompt caching prices B:** OpenAI prompt caching documentation — https://developers.openai.com/api/docs/guides/prompt-caching (verify provider-specific cache eligibility and reporting before configuring).

Do not claim provider-specific cache behavior until the exact model/provider documentation and an observed trace are attached.
