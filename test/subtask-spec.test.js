import test from "node:test";
import assert from "node:assert/strict";
import { buildSubtaskSpec } from "../src/subtask-spec.js";

test("subtask spec contains only explicitly supplied context", () => {
  const spec = buildSubtaskSpec({
    goal: "Add pagination",
    relevantFiles: ["src/api.js", "src/api.js"],
    constraints: ["Keep API compatible"],
    findings: ["The endpoint currently returns all rows"],
    acceptanceTests: ["GET /items?page=2 returns page two"]
  });
  assert.deepEqual(spec.relevantFiles, ["src/api.js"]);
  assert.match(spec.contextBoundary, /do not include the parent's full conversation history/);
});
