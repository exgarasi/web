import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../database/0040_admin_catalog_queue.sql", import.meta.url),
  "utf8",
);
const page = readFileSync(
  new URL("../src/app/admin/catalog/page.tsx", import.meta.url),
  "utf8",
);

test("admin catalog queue is restricted to active admin, super admin, and moderator users", () => {
  assert.match(migration, /u\.status = 'active'/i);
  assert.match(migration, /ur\.role in \('admin', 'super_admin', 'moderator'\)/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /set row_security = off/i);
});

test("catalog queue exposes only listing review fields and limits results", () => {
  assert.match(migration, /returns table\s*\([\s\S]*listing_id uuid[\s\S]*image_key text/i);
  assert.match(migration, /limit 100/i);
  assert.match(migration, /revoke all on function public\.app_admin_catalog_queue\(\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.app_admin_catalog_queue\(\) to exgarasi_app/i);
});

test("admin catalog page reads through the narrow queue function instead of RLS-blocked table joins", () => {
  assert.match(page, /from public\.app_admin_catalog_queue\(\)/i);
  assert.doesNotMatch(page, /from public\.listings l\s+join public\.products/i);
});
