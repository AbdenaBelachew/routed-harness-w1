import fs from "node:fs";
import path from "node:path";

export function appendJsonl(filePath, record) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 });
}

/** Pi's Usage: { input, output, cacheRead, cacheWrite, totalTokens, cost:{input,output,cacheRead,cacheWrite,total} }. Missing => null (never 0). */
export function extractUsage(message) {
  const u = message?.usage;
  if (!u || typeof u !== "object") return null;
  const n = (v) => (Number.isFinite(v) ? v : null);
  return {
    input: n(u.input), output: n(u.output), cacheRead: n(u.cacheRead ?? u.cache_read_input_tokens),
    cacheWrite: n(u.cacheWrite ?? u.cache_creation_input_tokens), totalTokens: n(u.totalTokens),
    cost: n(u.cost?.total),
    costParts: u.cost ? { input: n(u.cost.input), output: n(u.cost.output), cacheRead: n(u.cost.cacheRead), cacheWrite: n(u.cost.cacheWrite) } : null
  };
}

const SECRET = /(sk-[A-Za-z0-9_-]{8,}|nvapi-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|Bearer\s+[A-Za-z0-9._-]{8,}|api[_-]?key["':= ]+[A-Za-z0-9._-]{8,})/gi;
/** Defensive scrub: traces hold ids, numbers and rule names only; strip anything key-shaped from strings. */
export function redact(value) {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "string" ? v.replace(SECRET, "[redacted]") : v)));
}
