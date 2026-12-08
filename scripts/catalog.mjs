// Dump verified prices/cache config from the installed Pi catalog (USD per million tokens).
// Reads the static catalog files directly (read-only inspection; not a public export).
// Usage: node scripts/catalog.mjs <anthropic|openai> [idRegex]
import { pathToFileURL } from "node:url";
import path from "node:path";
const [provider, re] = process.argv.slice(2);
const file = path.resolve("node_modules/@earendil-works/pi-ai/dist/providers", `${provider}.models.js`);
const mod = await import(pathToFileURL(file).href);
const walk = (o, out = []) => { if (o && typeof o === "object") { if (o.id && o.cost) out.push(o); else for (const v of Object.values(o)) walk(v, out); } return out; };
for (const x of walk(mod)) if (!re || new RegExp(re).test(x.id)) console.log(JSON.stringify({ id: x.id, cost: x.cost, ctx: x.contextWindow, input: x.input, promptCache: x.promptCache, api: x.api }));
