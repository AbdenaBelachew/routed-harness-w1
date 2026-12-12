// Reproduces the worked example in DESIGN.md "Switch economics". Run: node scripts/switch-example.mjs
import { loadPolicy } from "../src/index.js";
import { estimateNextCall } from "../src/switch-cost.js";
const p = loadPolicy();
const [mini, sonnet, opus] = p.models;
const now = 1_000_000_000;
const show = (label, a) => console.log(label, JSON.stringify({ warm: a.cacheWarm, stay: [a.stay.mode, +a.stay.totalUsd.toFixed(4)], switch: [a.switch.mode, +a.switch.totalUsd.toFixed(4)] }));
for (const prefix of [20_000, 150_000]) for (const ageS of [30, 600]) {
  const a = estimateNextCall({ prefixTokens: prefix, current: opus, candidate: sonnet, lastCallAt: now - ageS * 1000, now, defaultWarmMs: p.cacheWarmDefaultMs, expectedOutputTokens: p.expectedOutputTokens });
  show(`opus->sonnet prefix=${prefix} idle=${ageS}s`, a);
}
for (const prefix of [20_000, 150_000]) {
  const a = estimateNextCall({ prefixTokens: prefix, current: sonnet, candidate: opus, lastCallAt: now - 30_000, now, defaultWarmMs: p.cacheWarmDefaultMs, expectedOutputTokens: p.expectedOutputTokens });
  show(`sonnet->opus (warm) prefix=${prefix}`, a);
}
