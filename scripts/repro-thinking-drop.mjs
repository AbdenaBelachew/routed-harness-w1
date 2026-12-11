// Safe, offline reproduction for RH-02: shows Pi's transformMessages() dropping prior-model
// `thinking` blocks when the target model differs. No network, no credentials.
// Run: node scripts/repro-thinking-drop.mjs
import { pathToFileURL } from "node:url";
import path from "node:path";
// transform-messages.js is not a public export of pi-ai; load it by file path (repro only).
const file = path.resolve(import.meta.dirname, "../node_modules/@earendil-works/pi-ai/dist/api/transform-messages.js");
const { transformMessages } = await import(pathToFileURL(file).href);
const assistant = (provider, model) => ({
  role: "assistant", provider, api: "anthropic-messages", model, stopReason: "stop", timestamp: 1,
  usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
  content: [{ type: "thinking", thinking: "private chain of reasoning about the ledger rounding", thinkingSignature: "" }, { type: "text", text: "visible summary" }]
});
const msgs = [{ role: "user", content: "fix it", timestamp: 0 }, assistant("anthropic", "claude-opus-4-6")];
const target = (provider, id) => ({ provider, id, api: "anthropic-messages", input: ["text"] });
const count = (out) => out.flatMap((m) => m.content ?? []).filter((b) => b?.type === "thinking").length;
console.log(`same model     thinking blocks kept: ${count(transformMessages(structuredClone(msgs), target("anthropic", "claude-opus-4-6")))}`);
console.log(`different model thinking blocks kept: ${count(transformMessages(structuredClone(msgs), target("anthropic", "claude-sonnet-4-6")))}`);
