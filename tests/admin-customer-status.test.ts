import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/admin/customers/route.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../database/0053_admin_user_status_control.sql", import.meta.url), "utf8");
const fixture = readFileSync(new URL("../database/tests/admin_user_status_control.sql", import.meta.url), "utf8");

test("customer status route keeps Admin permission and delegates mutation to the narrow RPC", () => {
  assert.match(route, /createAdminRoute\("users\.manage"/);
  assert.match(route, /if \(userId === access\.user\.id\)/);
  assert.match(route, /Admin tidak dapat mengubah status akunnya sendiri/);
  assert.match(route, /app_admin_set_user_status\(\$\{userId\}::uuid, \$\{nextStatus\}::text\)/);
  assert.doesNotMatch(route, /update public\.users set status=/);
  assert.doesNotMatch(route, /target\[0\]\.is_admin/);
});

test("missing function or grant returns a stable non-sensitive unavailable response", () => {
  assert.match(route, /function isStatusControlUnavailable\(error: unknown\): boolean/);
  assert.match(route, /databaseError\.code === "42883"/);
  assert.match(route, /databaseError\.code === "42501" && databaseError\.message !== "FORBIDDEN"/);
  assert.match(route, /code: "ACCOUNT_STATUS_CONTROL_UNAVAILABLE"/);
  assert.match(route, /Kontrol status akun belum tersedia/);
  assert.match(route, /\}, \{ status: 503 \}\)/);
  assert.doesNotMatch(route, /error\.message[^\n]*NextResponse\.json/);
  assert.doesNotMatch(route, /console\.(?:error|warn)\([^\n]*error/);
});

test("status RPC checks active Admin roles, locks rows, audits atomically, and grants only the app role", () => {
  assert.match(migration, /security definer[\s\S]*set search_path = ''[\s\S]*set row_security = off/i);
  assert.match(migration, /u\.status = 'active'[\s\S]*ur\.role in \('admin', 'super_admin'\)/i);
  assert.match(migration, /for share of u, ur/i);
  assert.match(migration, /for update of u/i);
  assert.match(migration, /SELF_STATUS_CHANGE/i);
  assert.match(migration, /PRIVILEGED_ACCOUNT_SUSPENSION_BLOCKED/i);
  assert.match(migration, /requested_status is null[\s\S]*requested_status not in \('active', 'suspended'\)/i);
  assert.match(migration, /update public\.users[\s\S]*status = requested_status::public\.user_status/i);
  assert.match(migration, /admin\.customer_status_changed/i);
  assert.match(migration, /jsonb_build_object\([\s\S]*'previous_status', target_row\.current_status::text,[\s\S]*'status', requested_status::text/i);
  assert.match(migration, /revoke all on function public\.app_admin_set_user_status\(uuid, text\)[\s\S]*from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function public\.app_admin_set_user_status\(uuid, text\)[\s\S]*to exgarasi_app/i);
  assert.doesNotMatch(migration, /grant update/i);
});

test("disposable SQL fixture covers suspend, restore, idempotency, and denied targets", () => {
  assert.match(fixture, /TEST_CUSTOMER_SUSPEND_FAILED/i);
  assert.match(fixture, /TEST_CUSTOMER_RESTORE_FAILED/i);
  assert.match(fixture, /TEST_IDEMPOTENT_AUDIT_DUPLICATED/i);
  assert.match(fixture, /TEST_EXPECTED_SELF_STATUS_REJECTION/i);
  assert.match(fixture, /TEST_EXPECTED_PRIVILEGED_SUSPENSION_REJECTION/i);
  assert.match(fixture, /TEST_EXPECTED_UNAUTHORIZED_STATUS_REJECTION/i);
  assert.match(fixture, /TEST_EXPECTED_INVALID_STATUS_REJECTION/i);
  assert.match(fixture, /rollback;/i);
  assert.match(fixture, /Never run this file in Production/i);
});
