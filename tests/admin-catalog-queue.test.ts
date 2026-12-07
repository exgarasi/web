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

test("moderation queue stays narrow while category details are read only for Admin roles", () => {
  assert.match(page, /from public\.app_admin_catalog_queue\(\)/i);
  assert.match(page, /canReadCategoryStatus = roles\.some\(\(role\) => role === "admin" \|\| role === "super_admin"\)/);
  assert.match(page, /from public\.listings l\s+join public\.products/i);
  assert.match(page, /categoryByListing\.get\(String\(item\.listing_id\)\)/);
});


const moderation = readFileSync(
  new URL("../src/app/admin/catalog/listing-moderation.tsx", import.meta.url),
  "utf8",
);
const detail = readFileSync(
  new URL("../src/app/admin/catalog/[listingId]/page.tsx", import.meta.url),
  "utf8",
);

test("full listing review details are linked only for admin and super admin", () => {
  assert.match(page, /canReadFullDetails=\{roles\.some\(\(role\) => role === "admin" \|\| role === "super_admin"\)\}/);
  assert.match(page, /canApproveListing=\{roles\.some\(\(role\) => roleHasPermission\(role, "catalog\.moderate"\)\)\}/);
  assert.match(moderation, /canReadFullDetails \? <Link href=/);
  assert.match(moderation, /\/admin\/catalog\/\$\{item\.id\}/);
});

test("full listing detail uses authenticated read-only data and existing catalog fields", () => {
  assert.match(detail, /getAdminAccess\("catalog\.read"\)/);
  assert.match(detail, /role === "admin" \|\| role === "super_admin"/);
  assert.match(detail, /withAuthenticatedDb/);
  assert.match(detail, /from public\.listings l[\s\S]*join public\.products p/);
  assert.match(detail, /public\.listing_images/);
  assert.match(detail, /l\.description_override, p\.description/);
  assert.match(detail, /p\.attributes as product_attributes/);
  assert.match(detail, /l\.attributes as listing_attributes/);
  assert.match(detail, /resolvePublicImageUrl/);
  assert.doesNotMatch(detail, /\b(insert into|update public\.|delete from)\b/i);
});
