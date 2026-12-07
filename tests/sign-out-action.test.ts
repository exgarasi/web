import assert from "node:assert/strict";
import test from "node:test";
import { completeSignOut } from "../src/lib/sign-out-action";

test("completeSignOut reports success when the session request succeeds", async () => {
  assert.equal(await completeSignOut(async () => ({})), true);
});

test("completeSignOut reports a returned sign-out error", async () => {
  assert.equal(await completeSignOut(async () => ({ error: new Error("request failed") })), false);
});

test("completeSignOut reports a network rejection", async () => {
  assert.equal(await completeSignOut(async () => { throw new Error("network unavailable"); }), false);
});
