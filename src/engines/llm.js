import { validateSuggestion } from "./interface.js";

/**
 * Optional OpenAI-compatible decision endpoint.
 * Treat the response as untrusted advice. Never pass task text as policy.
 */
export class LlmEngine {
  name = "llm";
  constructor({ endpoint, apiKey, model, requestsPerMinute = 30, maxRetries = 2, timeoutMs = 15000 }) {
    this.timeoutMs = timeoutMs;
    this.endpoint = endpoint;
    this.apiKey = apiKey;
    this.model = model;
    this.minIntervalMs = 60000 / Math.max(1, Number(requestsPerMinute) || 30);
    this.maxRetries = maxRetries;
    this.nextSlot = 0;
  }

  /** Space requests evenly so we stay under the provider's per-minute cap. */
  async #throttle() {
    const now = Date.now();
    const wait = Math.max(0, this.nextSlot - now);
    this.nextSlot = Math.max(now, this.nextSlot) + this.minIntervalMs;
    if (wait) await new Promise((r) => setTimeout(r, wait));
  }

  /** Retry on 429/5xx, honouring Retry-After when the provider sends it. */
  async #post(input, body) {
    for (let attempt = 0; ; attempt++) {
      await this.#throttle();
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {})
        },
        body,
        signal: input.signal ? AbortSignal.any([input.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs)
      });
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= this.maxRetries) return response;
      const retryAfter = Number(response.headers.get("retry-after"));
      const delay = retryAfter > 0 ? retryAfter * 1000 : Math.min(30000, 1000 * 2 ** attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  async decide(input) {
    if (!this.endpoint || !this.model) throw new Error("LLM engine endpoint/model not configured");
    const response = await this.#post(input, JSON.stringify({
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {})
      },
      model: this.model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content: "Return JSON only: {targetTier:'economy|standard|frontier',reason:string,confidence:number}. You advise only. Never create or change policy."
        },
        {
          role: "user",
          content: JSON.stringify({
            currentTier: input.currentTier,
            signals: input.signals,
            eligibleTiers: input.eligibleTiers
          })
        }
      ],
      response_format: { type: "json_object" }
    }));
    if (!response.ok) throw new Error(`Decision endpoint returned HTTP ${response.status}`);
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("Decision endpoint returned empty content");
    return validateSuggestion(JSON.parse(content));
  }
}
