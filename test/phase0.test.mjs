import test from "node:test";
import assert from "node:assert/strict";
import { validatePhase0 } from "../scripts/validate-phase0.mjs";

test("Phase 0 repository is complete and remains inside its boundary", async () => {
  assert.deepEqual(await validatePhase0(), []);
});

