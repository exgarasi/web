import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dbContext = readFileSync(new URL("../src/lib/db-context.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../database/0054_active_profile_auth_gate.sql", import.meta.url), "utf8");

test("suspended profiles fail closed during the existing authenticated identity lookup", () => {
  assert.equal((dbContext.match(/app_auth_profile_status_for_auth_user\(/g) ?? []).length, 1);
  assert.match(dbContext, /if \(!profile\) return undefined/);
  assert.match(dbContext, /if \(!profile\.is_active\) throw new UnauthenticatedError\(\)/);
  assert.match(dbContext, /from public\.app_auth_profile_status_for_auth_user/);
});

test("active-profile resolver is server-only and does not add a table write grant", () => {
  assert.match(migration, /returns table \(app_user_id uuid, is_active boolean\)/i);
  assert.match(migration, /security definer[\s\S]*set search_path = ''[\s\S]*set row_security = off/i);
  assert.match(migration, /u\.auth_user_id = p_auth_user_id/i);
  assert.match(migration, /u\.status = 'active'::public\.user_status/i);
  assert.match(migration, /revoke all on function public\.app_auth_profile_status_for_auth_user\(text\)[\s\S]*from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function public\.app_auth_profile_status_for_auth_user\(text\)[\s\S]*to exgarasi_app/i);
  assert.doesNotMatch(migration, /grant update/i);
});
