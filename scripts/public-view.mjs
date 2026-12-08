// Builds responder-safe views of each scenario (PUBLIC HALF only) and fails if the public half
// names source locations or mechanism terms that belong to the sealed half.
// Usage: node scripts/public-view.mjs          -> writes interim/public/RH-0N.public.md, exits 1 on leaks
import fs from "node:fs";
import path from "node:path";
const dir = path.resolve(import.meta.dirname, "../interim/world");
const out = path.resolve(import.meta.dirname, "../interim/public");
fs.mkdirSync(out, { recursive: true });
const DENY = [/latestUserText/, /transformMessages|transform-messages|isSameModel/, /pathIsSensitive|applyPolicy|estimateNextCall/,
  /src\/(index|policy|switch-cost|paths|router)\.js/, /src\/engines\//, /cacheWarmDefaultMs/, /\?\?/, /root cause/i, /zero-write|zero write/i,
  /dropp?(s|ed)? .*thinking|thinking .*dropp/i];
let leaks = 0;
for (const f of fs.readdirSync(dir).filter((n) => /^RH-\d+\.md$/.test(n))) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  const start = text.indexOf("## PUBLIC HALF"), end = text.indexOf("## SEALED HALF");
  if (start < 0 || end < 0) { console.error(`${f}: missing PUBLIC/SEALED markers`); leaks++; continue; }
  const pub = text.slice(start, end).trimEnd() + "\n";
  const title = text.split("\n")[0];
  for (const re of DENY) { const m = pub.match(re); if (m) { leaks++; console.error(`LEAK ${f}: /${re.source}/ -> "${m[0]}"`); } }
  fs.writeFileSync(path.join(out, f.replace(".md", ".public.md")), `${title.replace(/ — .*/, "")} — responder view\n\n${pub}`);
}
console.log(leaks ? `${leaks} leak(s)` : "public halves clean");
process.exit(leaks ? 1 : 0);
