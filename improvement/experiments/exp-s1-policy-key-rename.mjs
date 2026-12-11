import fs from 'node:fs';
import { applyPolicy } from 'file:///D:/tenx/week1/routed-harness-w1/src/policy.js';
const policy = JSON.parse(fs.readFileSync('D:/tenx/week1/routed-harness-w1/policy/policy.json','utf8'));
const models = policy.models;
const current = models.find(m=>m.tier==='economy');
const run = (label, pol) => {
  let r; try { r = applyPolicy({ suggestion:{targetTier:'economy'}, current, models, policy: pol, estimate:()=>({}), taskText:'review src/payments/ledger.ts', observedPaths:['src/payments/ledger.ts'] }); } catch(e){ r={threw:String(e)} }
  console.log(label, JSON.stringify({action:r.action, model:r.model?.id, rule:r.rule, sensitive:r.sensitive, floor:r.floor, requiredTier:r.requiredTier}));
};
run('A current key  sensitiveMinimumTier=frontier ->', policy);
const renamed = { ...policy }; renamed.minTier = renamed.sensitiveMinimumTier; delete renamed.sensitiveMinimumTier;
run('B key renamed to minTier (reader unchanged) ->', renamed);
const fixed = { ...renamed, sensitiveMinimumTier: renamed.minTier };
run('C reader re-pointed (alias restored)         ->', fixed);
