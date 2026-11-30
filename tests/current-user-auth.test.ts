import assert from "node:assert/strict";
import test from "node:test";
import { UnauthenticatedError } from "../src/lib/auth-errors";
import { createCurrentUserResolver } from "../src/lib/current-user";

test("expired session returns signed-out state for the orders page", async () => {
  const getCurrentUser = createCurrentUserResolver(async () => { throw new UnauthenticatedError(); });
  assert.equal(await getCurrentUser(), null);
});

test("database outage propagates instead of returning signed-out state", async () => {
  const databaseError = new Error("HYPERDRIVE_CONNECTION_TIMEOUT");
  const getCurrentUser = createCurrentUserResolver(async () => { throw databaseError; });
  await assert.rejects(getCurrentUser(), (error) => error === databaseError);
});

test("valid session returns the resolved application profile", async () => {
  const fakeTx = async () => [{ id: "buyer-1", email: "buyer@example.test", full_name: "Buyer", status: "active", roles: ["buyer"] }];
  const getCurrentUser = createCurrentUserResolver(async (callback) => callback(fakeTx as never, "buyer-1"));
  const user = await getCurrentUser();
  assert.equal(user?.id, "buyer-1");
  assert.deepEqual(user?.roles, ["buyer"]);
});
