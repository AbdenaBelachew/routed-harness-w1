/**
 * Fresh-context handoff contract. Parent history is deliberately not copied.
 * The caller must provide the relevant facts explicitly.
 */
export function buildSubtaskSpec({ goal, relevantFiles = [], constraints = [], findings = [], acceptanceTests = [] }) {
  if (!goal || !String(goal).trim()) throw new Error("A sub-task goal is required");
  return {
    schemaVersion: "1.0",
    goal: String(goal).trim(),
    relevantFiles: [...new Set(relevantFiles)],
    constraints,
    parentFindings: findings,
    acceptanceTests,
    contextBoundary: "Fresh context: do not include the parent's full conversation history."
  };
}
