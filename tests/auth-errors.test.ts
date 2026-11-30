import assert from "node:assert/strict";
import test from "node:test";
import { isUnauthenticatedError, UnauthenticatedError } from "../src/lib/auth-errors";

test("only an explicit missing-session error is classified as signed out", () => {
  assert.equal(isUnauthenticatedError(new UnauthenticatedError()), true);
  assert.equal(isUnauthenticatedError(new Error("UNAUTHENTICATED")), false);
  assert.equal(isUnauthenticatedError(new Error("APPLICATION_PROFILE_NOT_FOUND")), false);
  assert.equal(isUnauthenticatedError(new Error("connection timeout")), false);
  assert.equal(isUnauthenticatedError(new Error("permission denied")), false);
  assert.equal(isUnauthenticatedError(null), false);
});

test("database and runtime failures remain errors, not logout signals", () => {
  for (const error of [new Error("ECONNRESET"), new Error("DATABASE_RUNTIME_ROLE_MISMATCH"), new Error("APPLICATION_PROFILE_NOT_FOUND")]) {
    assert.equal(isUnauthenticatedError(error), false);
  }
});
