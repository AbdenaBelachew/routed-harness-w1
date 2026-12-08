import { validateSuggestion } from "./interface.js";

/**
 * Optional OpenAI-compatible decision endpoint.
 * Treat the response as untrusted advice. Never pass task text as policy.
 */
export class LlmEngine {
  constructor({ endpoint, apiKey, model }) {
    this.endpoint = endpoint;
    this.apiKey = apiKey;
    this.model = model;
  }

  async decide(input) {
    if (!this.endpoint || !this.model) throw new Error("LLM engine endpoint/model not configured");
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {})
      },
      body: JSON.stringify({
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
      }),
      signal: input.signal
    });
    if (!response.ok) throw new Error(`Decision endpoint returned HTTP ${response.status}`);
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("Decision endpoint returned empty content");
    return validateSuggestion(JSON.parse(content));
  }
}
