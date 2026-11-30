import assert from "node:assert/strict";
import test from "node:test";
import { isUnauthenticatedError } from "../src/lib/auth-errors";
import { resolveAuthenticatedContext } from "../src/lib/auth-session";

test("valid session resolves the application user context", async () => {
  let profileLookups = 0;
  const result = await resolveAuthenticatedContext({
    getSession: async () => ({ user: { id: "auth-user-1" } }),
    resolveAppUserId: async (session) => {
      profileLookups += 1;
      assert.equal(session.user.id, "auth-user-1");
      return "app-user-1";
    },
  });
  assert.equal(result.appUserId, "app-user-1");
  assert.equal(profileLookups, 1);
});

test("expired or missing session is the only condition classified as unauthenticated", async () => {
  await assert.rejects(
    resolveAuthenticatedContext({ getSession: async () => null, resolveAppUserId: async () => "unused" }),
    (error) => isUnauthenticatedError(error),
  );
});

test("session backend failure is propagated and does not become a logout", async () => {
  const backendError = new Error("AUTH_DATABASE_TIMEOUT");
  let profileLookups = 0;
  await assert.rejects(
    resolveAuthenticatedContext({
      getSession: async () => { throw backendError; },
      resolveAppUserId: async () => { profileLookups += 1; return "unused"; },
    }),
    (error) => error === backendError && !isUnauthenticatedError(error),
  );
  assert.equal(profileLookups, 0);
});

test("application profile database failure is propagated and does not become a logout", async () => {
  const databaseError = new Error("DATABASE_CONNECTION_RESET");
  await assert.rejects(
    resolveAuthenticatedContext({
      getSession: async () => ({ user: { id: "auth-user-1" } }),
      resolveAppUserId: async () => { throw databaseError; },
    }),
    (error) => error === databaseError && !isUnauthenticatedError(error),
  );
});

test("missing application profile is a backend integrity error, not an expired session", async () => {
  await assert.rejects(
    resolveAuthenticatedContext({
      getSession: async () => ({ user: { id: "auth-user-1" } }),
      resolveAppUserId: async () => null,
    }),
    (error) => error instanceof Error && error.message === "APPLICATION_PROFILE_NOT_FOUND" && !isUnauthenticatedError(error),
  );
});
