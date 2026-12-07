import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/admin/customers/route.ts", import.meta.url), "utf8");

test("customer status writes retain admin guards and typed audit values in one transaction", () => {
  assert.match(route, /createAdminRoute\("users\.manage"/);
  assert.match(route, /if \(userId === access\.user\.id\)/);
  assert.match(route, /if \(target\[0\]\.is_admin && !superAdmin\)/);
  assert.match(route, /await withAuthenticatedDb\(async \(tx\) =>/);
  assert.match(route, /update public\.users set status=/);
  assert.match(route, /jsonb_build_object\('previous_status',\$\{String\(target\[0\]\.status\)\}::text,'status',\$\{nextStatus\}::text\)/);
  assert.match(route, /admin\.customer_status_changed/);
});

test("insufficient database privilege returns a stable non-sensitive unavailable response", () => {
  assert.match(route, /function isInsufficientPrivilege\(error: unknown\): boolean/);
  assert.match(route, /\.code === "42501"/);
  assert.match(route, /code: "ACCOUNT_STATUS_CHANGE_NOT_CONFIGURED"/);
  assert.match(route, /error: "Perubahan status akun belum dikonfigurasi\. Hubungi administrator platform\."/);
  assert.match(route, /\}, \{ status: 503 \}\)/);
  assert.doesNotMatch(route, /error\.message[^\n]*NextResponse\.json/);
  assert.doesNotMatch(route, /console\.(?:error|warn)\([^\n]*error/);
});

test("non-insufficient privilege responses retain existing authorization and domain outcomes", () => {
  assert.match(route, /createAdminRoute\("users\.manage"/);
  assert.match(route, /if \(userId === access\.user\.id\)/);
  assert.match(route, /if \(target\[0\]\.is_admin && !superAdmin\)/);
  assert.match(route, /message === "USER_NOT_FOUND" \? "Akun tidak ditemukan\."/);
  assert.match(route, /message === "PRIVILEGED_ACCOUNT" \? "Hanya Super Admin/);
  assert.match(route, /message === "UNAUTHENTICATED" \? "Silakan masuk kembali\."/);
});
