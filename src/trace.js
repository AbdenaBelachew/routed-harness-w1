import fs from "node:fs";
import path from "node:path";

export function appendJsonl(filePath, record) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 });
}

export function extractUsage(message) {
  const u = message?.usage;
  if (!u) return null;
  return {
    input: u.input ?? null,
    output: u.output ?? null,
    cacheRead: u.cacheRead ?? u.cache_read_input_tokens ?? null,
    cacheWrite: u.cacheWrite ?? u.cache_creation_input_tokens ?? null,
    totalTokens: u.totalTokens ?? null,
    cost: u.cost?.total ?? null
  };
}
