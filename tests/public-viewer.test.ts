import test from "node:test";
import assert from "node:assert/strict";
import { getPublicViewer } from "../src/lib/public-viewer";

test("public viewer keeps an authenticated profile when session lookup succeeds", async () => {
  const profile = { id: "buyer-1", name: "Buyer" };
  assert.equal(await getPublicViewer(async () => profile), profile);
});

test("public viewer returns anonymous state when no session exists", async () => {
  assert.equal(await getPublicViewer(async () => null), null);
});

test("public pages remain renderable when optional session lookup fails", async () => {
  assert.equal(await getPublicViewer(async () => { throw new Error("auth unavailable"); }), null);
});
