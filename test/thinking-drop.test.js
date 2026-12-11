// Context integrity against Pi's REAL transformMessages() (function level, no provider call).
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Pi keeps a thinking block for the same model and drops it on a model change (CLAIMS C8)", () => {
  const r = spawnSync(process.execPath, [path.join(root, "scripts", "repro-thinking-drop.mjs")], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /same model\s+thinking blocks kept: 1/);
  assert.match(r.stdout, /different model thinking blocks kept: 0/);
});
