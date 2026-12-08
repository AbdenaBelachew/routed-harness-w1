import test from "node:test";
import assert from "node:assert/strict";
import { normalizePath, pathIsSensitive, textMentionsSensitivePath } from "../src/paths.js";
const cfg = ["payments/", "auth/"];

test("Windows, drive-letter, WSL and case variants all match", () => {
  for (const p of ["src\\payments\\ledger.ts", "C:\\repo\\Payments\\x.js", "/mnt/d/repo/AUTH/login.py", "./src/../src/auth/a.ts"])
    assert.equal(pathIsSensitive(p, cfg), true, p);
});
test("segment match: repayments/ and author.js are NOT sensitive", () => {
  assert.equal(pathIsSensitive("src/repayments/x.js", cfg), false);
  assert.equal(pathIsSensitive("src/author.js", cfg), false);
});
test("dot-dot traversal out of payments is normalized", () => {
  assert.equal(normalizePath("src/payments/../utils/a.js"), "src/utils/a.js");
  assert.equal(pathIsSensitive("src/payments/../utils/a.js", cfg), false);
});
test("free text tokens", () => {
  assert.equal(textMentionsSensitivePath("please fix src/payments/ledger.ts today", cfg), true);
  assert.equal(textMentionsSensitivePath("update the readme", cfg), false);
});
