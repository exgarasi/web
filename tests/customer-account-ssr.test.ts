import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../src/app/account/dashboard/page.tsx", import.meta.url), "utf8");
const profile = readFileSync(new URL("../src/app/account/profile/page.tsx", import.meta.url), "utf8");

test("buyer dashboard resolves identity and owned orders in one authenticated database context", () => {
  assert.equal((dashboard.match(/withAuthenticatedDb\(/g) ?? []).length, 1);
  assert.doesNotMatch(dashboard, /getCurrentUser/);
  assert.match(dashboard, /where u\.id = public\.app_current_user_id\(\)/);
  assert.match(dashboard, /where buyer_user_id=\$\{user\.id\}::uuid/);
  assert.match(dashboard, /isUnauthenticatedError\(error\)/);
});

test("buyer profile loads profile and roles in one authenticated database context", () => {
  assert.equal((profile.match(/withAuthenticatedDb\(/g) ?? []).length, 1);
  assert.doesNotMatch(profile, /getCurrentUser/);
  assert.match(profile, /where u\.id = public\.app_current_user_id\(\)/);
  assert.match(profile, /u\.phone/);
  assert.match(profile, /array_agg\(distinct ur\.role\)/);
  assert.match(profile, /isUnauthenticatedError\(error\)/);
  assert.match(profile, /roles=\{profile\.roles as string\[\]\}/);
});
