// Run: mkdir /tmp/v1 && git archive 1bbbb5e | tar -x -C /tmp/v1 && cp this-file /tmp/v1/r.mjs && cd /tmp/v1 && node r.mjs
import { applyPolicy } from "./src/policy.js";
import { estimateNextCall } from "./src/switch-cost.js";
const models=[{tier:"economy",provider:"openai",id:"gpt-5-mini",allowed:true,pricesUsdPerMillion:{input:.25,output:2,cacheRead:.025,cacheWrite:0}},{tier:"frontier",provider:"anthropic",id:"claude-opus-4-6",allowed:true,pricesUsdPerMillion:{input:5,output:25,cacheRead:.5,cacheWrite:6.25}}];
const policy={sensitivePaths:["payments/","auth/","security/"],sensitiveMinimumTier:"frontier"};
const est={stay:{totalUsd:0.0004},switch:{totalUsd:0.1}};
console.log(JSON.stringify(applyPolicy({suggestion:{targetTier:"economy"},current:models[0],models,policy,estimates:est,taskText:"Fix the settlement reconciliation bug where daily totals drift by one cent."})));
console.log(JSON.stringify(applyPolicy({suggestion:{targetTier:"economy"},current:models[0],models,policy,estimates:est,taskText:"edit payments/ledger.js"})));
const e=estimateNextCall({prefixTokens:18500,current:models[1],candidate:models[0],lastCallAt:Date.now()-400000,cacheWarmMs:300000});
console.log(JSON.stringify(e));
