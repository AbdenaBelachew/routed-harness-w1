import { loadPolicy } from "../src/index.js";
export const policy = loadPolicy();
export const [mini, sonnet, opus] = policy.models;
export const clone = (o) => JSON.parse(JSON.stringify(o));
const est = (stay, sw) => ({ stay: { totalUsd: stay }, switch: { totalUsd: sw } });
export { est };
