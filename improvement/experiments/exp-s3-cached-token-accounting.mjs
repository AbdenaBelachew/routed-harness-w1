import fs from 'node:fs';
import { extractUsage } from 'file:///D:/tenx/week1/routed-harness-w1/src/trace.js';
import { buildReceipt } from 'file:///D:/tenx/week1/routed-harness-w1/src/receipt.js';
const policy = JSON.parse(fs.readFileSync('D:/tenx/week1/routed-harness-w1/policy/policy.json','utf8'));
// Sonnet 4.6 rates from policy.json: input 3, cacheRead 0.3, cacheWrite 3.75, output 15 (USD/M)
const r = { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 };
const cost = (u) => (u.input*r.input + u.cacheRead*r.cacheRead + u.cacheWrite*r.cacheWrite + u.output*r.output)/1e6;
// Warm turn as the provider reports it (Anthropic-style field names, which extractUsage maps)
const payloadOld = { input: 1200, output: 800, cache_read_input_tokens: 17300, cache_creation_input_tokens: 0, totalTokens: 19300 };
// Same turn after a hypothetical field rename (illustrative payload, NOT a documented Anthropic change)
const payloadNew = { input: 1200, output: 800, cached_tokens: 17300, cache_write_tokens: 0, totalTokens: 19300 };
for (const [label, p] of [['old names', payloadOld], ['renamed   ', payloadNew]]) {
  const u = extractUsage({ usage: p });
  const denom = (u.input ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0);
  console.log(label, 'extracted cacheRead =', u.cacheRead, 'cacheWrite =', u.cacheWrite, 'hitRate =', denom ? (u.cacheRead ?? 0)/denom : null);
}
// Provider-billed cost (true counts) vs internally calculated cost when cacheRead is lost (read as null -> input unchanged)
const trueCost = cost({ input: 1200, cacheRead: 17300, cacheWrite: 0, output: 800 });
const lostRead = cost({ input: 1200, cacheRead: 0, cacheWrite: 0, output: 800 });
const ifBilledAsInput = cost({ input: 1200 + 17300, cacheRead: 0, cacheWrite: 0, output: 800 });
console.log({ trueCost: +trueCost.toFixed(6), meterIfCachedTokensDropped: +lostRead.toFixed(6), meterIfCachedBilledAsFreshInput: +ifBilledAsInput.toFixed(6) });
// 10-turn session receipt with renamed fields
const turns = Array.from({length:10}, () => ({ model:'anthropic/claude-sonnet-4-6', usage: extractUsage({usage: payloadNew}) }));
const rc = buildReceipt({ calls: turns, switches:0, policy, wallClockMs: 1 });
console.log('receipt actual:', JSON.stringify({input:rc.actual.input, cacheRead:rc.actual.cacheRead, hit:rc.actual.cacheHitRate, callsMissingUsage: rc.callsMissingUsage}));
