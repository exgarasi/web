import test from "node:test";
import assert from "node:assert/strict";
import { getSafeAdminErrorDiagnostics } from "../src/lib/admin-error-diagnostics";

test("admin category diagnostics include SQL classification without exposing database messages", () => {
  const error = Object.assign(new Error("violates row-level security policy for private seller data"), {
    code: "42501",
    schema_name: "public",
    table_name: "audit_logs",
    detail: "contains private values",
  });

  const diagnostics = getSafeAdminErrorDiagnostics(error, "update");
  assert.deepEqual(diagnostics, {
    event: "admin.category.write_failed",
    operation: "update",
    errorName: "Error",
    sqlState: "42501",
    schema: "public",
    table: "audit_logs",
  });
  assert.equal(JSON.stringify(diagnostics).includes("private"), false);
});

test("admin category diagnostics inspect nested causes but reject unsafe identifiers", () => {
  const error = Object.assign(new Error("outer failure"), {
    cause: Object.assign(new Error("inner failure"), {
      code: "23505",
      constraint_name: "categories_slug_key",
      column_name: "slug; select * from users",
    }),
  });

  assert.deepEqual(getSafeAdminErrorDiagnostics(error, "unexpected"), {
    event: "admin.category.write_failed",
    operation: "update",
    errorName: "Error",
    sqlState: "23505",
    constraint: "categories_slug_key",
  });
});
