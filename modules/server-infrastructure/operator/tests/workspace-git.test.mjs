import test from "node:test";
import assert from "node:assert/strict";
import { hasUnintegratedPatches } from "../server/workspace-git.js";
test("only patches absent upstream block workspace reuse", () => {
  assert.equal(hasUnintegratedPatches(""), false);
  assert.equal(hasUnintegratedPatches("- aaa equivalent\n- bbb equivalent\n"), false);
  assert.equal(hasUnintegratedPatches("- aaa equivalent\r\n+ bbb unique\r\n"), true);
});
