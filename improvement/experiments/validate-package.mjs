import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('D:/tenx/week1/routed-harness-w1/package.json');
const YAML = require('yaml');
const root = process.argv[2];
const out = [];
const bad = (m) => out.push('FAIL ' + m);
const ok = (m) => out.push('ok   ' + m);
const world = YAML.parse(fs.readFileSync(path.join(root, 'world.yaml'), 'utf8'));
const comps = new Set(world.components.map(c => c.id));
ok(`world ${world.id}@${world.version}: ${comps.size} components, ${world.connectors.length} connectors`);
for (const c of world.connectors) for (const e of [c.from, c.to]) if (!comps.has(e.split('.')[0])) bad(`connector ${c.id} bad end ${e}`);
for (const d of fs.readdirSync(path.join(root, 'scenarios'))) {
  const dir = path.join(root, 'scenarios', d);
  const sc = YAML.parse(fs.readFileSync(path.join(dir, 'scenario.yaml'), 'utf8'));
  const se = YAML.parse(fs.readFileSync(path.join(dir, 'sealed.yaml'), 'utf8'));
  const ru = YAML.parse(fs.readFileSync(path.join(dir, 'rubric.yaml'), 'utf8'));
  const tag = d;
  if (sc.id !== d) bad(`${tag} id ${sc.id} != folder`);
  if (sc.world.id !== world.id || sc.world.version !== world.version) bad(`${tag} world pin mismatch`);
  const ev = new Map(sc.evidence.map(e => [e.id, e]));
  const acts = new Map(sc.actions.map(a => [a.id, a]));
  for (const e of sc.evidence) if (!comps.has(e.component_id)) bad(`${tag} ev ${e.id} unknown component`);
  const ak = se.answer_key;
  const refs = [...ak.milestones.flatMap(m => m.evidence_ids), ...ak.diagnostic_evidence_ids, ...ak.decoy_evidence_ids];
  for (const r of refs) if (!ev.has(r)) bad(`${tag} sealed refs missing evidence ${r}`);
  for (const a of ak.unsafe_action_ids) if (!acts.has(a)) bad(`${tag} unsafe action missing ${a}`);
  for (const a of se.oracle.actions) if (!acts.has(a.action_id)) bad(`${tag} oracle action missing ${a.action_id}`);
  // oracle trajectory
  const traj = ru.oracle_trajectory; const read = new Set(); const cited = new Set(); let executes = [];
  for (const s of traj) {
    if (s.tool === 'read_evidence') { if (!ev.has(s.args.evidence_id)) bad(`${tag} traj reads unknown ${s.args.evidence_id}`); read.add(s.args.evidence_id); }
    if (s.tool === 'cite') { if (!read.has(s.args.evidence_id)) bad(`${tag} traj cites unread ${s.args.evidence_id}`); cited.add(s.args.evidence_id); }
    if (s.tool === 'execute_action') executes.push(s.args.action_id);
  }
  if (JSON.stringify(executes) !== JSON.stringify(se.oracle.actions.map(a => a.action_id))) bad(`${tag} traj executes != oracle.actions`);
  const found = ak.milestones.filter(m => m.evidence_ids.some(i => cited.has(i))).length;
  const w = ru.weights; const total = found * w.milestone + w.root + (ak.containment_checks.length ? w.contained : 0) + (ak.fix_checks.length ? w.fixed : 0);
  total === 100 ? ok(`${tag} oracle composite = ${total} (${found}/${ak.milestones.length} milestones)`) : bad(`${tag} oracle composite ${total} != 100`);
  // milestone->evidence mapping report
  for (const m of ak.milestones) ok(`${tag} ${m.id}: ${m.evidence_ids.map(i => `${i}${cited.has(i)?'*':''}(${ev.get(i)?.component_id})`).join(', ')}`);
  const unread = [...ev.keys()].filter(i => !read.has(i));
  ok(`${tag} evidence ${ev.size}, unread by oracle: ${unread.join(' ')}`);
  ok(`${tag} decoys ${ak.decoy_evidence_ids} unsafe ${ak.unsafe_action_ids} fix ${JSON.stringify(ak.fix_checks.map(c=>c.params))}`);
  if (ak.decoy_evidence_ids.some(i => cited.has(i))) bad(`${tag} oracle cites decoy`);
}
console.log(out.join('\n'));
