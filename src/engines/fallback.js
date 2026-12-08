/** Wrap a primary engine; on ANY failure (timeout, HTTP, schema) use the deterministic engine. Advice only. */
export class FallbackEngine {
  constructor(primary, fallback) { this.primary = primary; this.fallback = fallback; this.name = `${primary.name ?? "primary"}+fallback`; }
  async decide(input) {
    try {
      return { ...(await this.primary.decide(input)), engine: this.primary.name ?? "primary" };
    } catch (err) {
      const s = await this.fallback.decide(input);
      return { ...s, engine: this.fallback.name ?? "rules", fallbackReason: String(err?.message ?? err).slice(0, 200) };
    }
  }
}
