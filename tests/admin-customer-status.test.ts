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
