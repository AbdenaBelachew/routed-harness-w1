# EVIDENCE_RESEARCH (Stage B). Access date for all rows: 2026-12-09

Separation rule: every row below is **external technical evidence** about how a real provider or standard behaves. None of it shows that the **fictional Copperline incidents** (people, tickets, times in the scenario files) happened.
Verification key: **V** = verbatim text was read; **S** = only a fetch-tool summary was seen (re-read before quoting); **NF** = looked for, not found.

## Scenario 1: The floor that stopped applying
| Source (publisher), URL | Claim and quote | Limit |
|---|---|---|
| JSON Schema, "object", https://json-schema.org/understanding-json-schema/reference/object#additionalproperties (V) | "By default any additional properties are allowed." and "By default, the properties defined by the `properties` keyword are not required." | Supports the general point that a schema-valid document can carry a renamed key without being rejected. Does not show any specific product reads defaults this way. |
| Pi docs, https://docs.pi.dev/latest/extensions (V partial) | `turn_start`: "Fired for each turn (one LLM response + tool calls)." `model_select` fires on `pi.setModel()`. | Nothing on config-key handling (NF). |
| Anthropic rate limits, https://platform.claude.com/docs/en/api/rate-limits (V) | 429: "wait that many seconds before retrying" with `retry-after`. | Relevant to the decoy only (rate limits do not change the model). |
| OpenAI error codes, https://developers.openai.com/api/docs/guides/error-codes (V) | 503 `server_is_overloaded`: "The requested model is temporarily overloaded." | Decoy context. |
| Amazon Bedrock cross-Region inference, https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.md (V) | "add bounded retries and multi-Region or multi-model fallback in your application" | Fallback is the caller's job, supporting that a router (not the provider) decides on a cheaper tier. |
| OpenRouter "Model Fallbacks" (V) | "If the first model returns an error, OpenRouter will automatically try the next model in the list." | Does not say fallbacks respect constraints (NF). |
**Not found:** a primary source that a renamed config key is silently defaulted (Kubernetes page gave nothing on this, S). OpenAI and Anthropic response `model` field semantics (alias vs resolved) NOT verified. The "unset floor" behaviour is **simulated Copperline behaviour**, grounded only in our own repo evidence (`FAILURES.md`, `evidence/observed-repro-2026-12-08.txt`).

## Scenario 2: The model that changed mid-task
| Source, URL | Claim and quote | Limit |
|---|---|---|
| Anthropic "Model deprecations", https://platform.claude.com/docs/en/about-claude/model-deprecations (V) | "Requests to retired models fail." Messages API "returns a 404 `not_found_error`." "at least 60 days' notice before retirement." | **Contradiction to fix:** same page lists `claude-opus-4-6` as active, retirement "not sooner than" Feb 5, 2027. Our scenario retires it on 2026-12-08. |
| Anthropic "Claude API errors", https://platform.claude.com/docs/en/api/errors (V partial) | `not_found_error` HTTP 404; `overloaded_error` 529. | |
| OpenAI "Deprecations", https://developers.openai.com/api/docs/deprecations (V) | "Shutdown. The model no longer accepts requests through the standard API." Generally available models: "At least 6 months." notice, by email and docs. | The error returned after shutdown is NF. |
| OpenAI rate limits, https://developers.openai.com/api/docs/guides/rate-limits (V) | "a request returns `model_not_found`"; 429 "wait at least that long and add a small random delay". | No HTTP status for model_not_found stated. |
| Bedrock and OpenRouter pages above | Fallback is application/router behaviour. | |
**Documented:** retirement makes requests fail; providers announce in advance; fallback is done by the caller. **Not documented, simulated only:** that a running session silently changes model. We must not claim retirement changes a session's model by itself. Pi's thinking-block drop is from our own observation (`scripts/repro-thinking-drop.mjs`), not an external source.

## Scenario 3: The cache that reads zero
| Source, URL | Claim and quote | Limit |
|---|---|---|
| Anthropic "Prompt caching", https://platform.claude.com/docs/en/build-with-claude/prompt-caching (V) | "if both `cache_creation_input_tokens` and `cache_read_input_tokens` are 0, the prompt was not cached" | Total-input formula is S only. |
| OpenAI "Prompt caching", https://developers.openai.com/api/docs/guides/prompt-caching (V) | "Track `usage.input_tokens_details.cached_tokens`"; "cached_tokens counts billed reads" (S). | `SOURCES.md` records `prompt_tokens_details.cached_tokens` for Chat Completions; not re-verified today. |
| Google Gemini "Context caching", https://aistudio.google.com/docs/caching (V; redirected from ai.google.dev) | generateContent reads `usage_metadata.cached_content_token_count`; Interactions API reads `usage.total_cached_tokens`; "Read `interaction.usage.total_cached_tokens` instead of ..." | Directly documents that cached-token field names differ across APIs from one provider. |
| Gemini API reference (V partial) | `cachedContentTokenCount`, `promptTokenCount` ("still the total effective prompt size"). | |
| Anthropic "API versions", https://platform.claude.com/docs/en/api/versioning (V) | Clients send an `anthropic-version` header; "Add additional values to the output." | **Contradiction to fix:** nothing says a version "becomes the default for an account"; a field *rename* within a version is not documented. |
| Anthropic API release notes (V partial) | New usage fields added with dates (e.g. `usage.output_tokens_details.thinking_tokens`, 2026-05-27). | No cache field renames found. |
| Anthropic "Usage and Cost API" (V) | "Match internal records with Anthropic billing"; usage lags about 30 minutes. | Cached-token field names NF; page marks itself legacy. |
| OpenAI changelog (V) | No entry on cached_tokens fields (NF). | |
**Supports:** downstream code that maps one provider's cached-token field name can read zero when another API/version names it differently (Gemini example is documented). **Simulated only:** Copperline's meter reading the wrong field after a provider change.

## Source limits to disclose
Several pages were large; only the first ~40k characters were read verbatim. Items marked S must be re-read before any quote is used in a scenario file.
