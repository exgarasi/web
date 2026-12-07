import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../database/0037_admin_listing_moderation.sql", import.meta.url),
  "utf8",
);
const approvalDraft = readFileSync(
  new URL("../database/drafts/admin-listing-approval-completeness.sql", import.meta.url),
  "utf8",
);
const moderationRoute = readFileSync(
  new URL("../src/app/api/admin/catalog/[listingId]/moderation/route.ts", import.meta.url),
  "utf8",
);
const approvalSqlFixture = readFileSync(
  new URL("../database/tests/admin_listing_approval_completeness.sql", import.meta.url),
  "utf8",
);

test("listing moderation database authorization matches catalog.moderate RBAC", () => {
  assert.match(migration, /ur\.role in \('admin', 'super_admin', 'moderator'\)/i);
  assert.doesNotMatch(migration, /if not public\.app_is_admin\(\)/i);
});

test("listing moderation rejects a null or unsupported decision", () => {
  assert.match(
    migration,
    /requested_decision is null\s+or requested_decision not in \('approved', 'rejected'\)/i,
  );
});

test("approval validates complete buyer-visible catalog data under database row locks", () => {
  assert.match(approvalDraft, /requested_review_note text default null/i);
  assert.match(approvalDraft, /for update of l, p, s/i);
  assert.match(approvalDraft, /category_row\.is_active[\s\S]*category_row\.vertical <> 'automotive'/i);
  assert.match(approvalDraft, /category_row\.slug not like 'catalog-%'/i);
  assert.match(approvalDraft, /root_row\.parent_id is not null[\s\S]*root_row\.is_active[\s\S]*root_row\.vertical <> 'automotive'[\s\S]*root_row\.slug not like 'catalog-%'/i);
  assert.match(approvalDraft, /from public\.inventories i[\s\S]*for update/i);
  assert.match(approvalDraft, /from public\.listing_images li[\s\S]*for share/i);
  assert.match(approvalDraft, /listing_approval_incomplete/i);
  assert.match(approvalDraft, /listing_image_required/i);
  assert.match(approvalDraft, /ur\.role in \('admin', 'super_admin', 'moderator'\)/i);
  assert.doesNotMatch(approvalDraft, /requested_decision = 'approved'[\s\S]{0,200}ur\.role in \('admin', 'super_admin'\)/i);
  assert.match(approvalDraft, /inventory_row\.physical_stock > 100000/i);
  assert.match(approvalDraft, /btrim\(coalesce\(listing_row\.seller_sku, ''\)\) !~ '\^\[A-Za-z0-9\]\[A-Za-z0-9\._-\]\{0,63\}\$'/i);
  assert.match(approvalDraft, /length\(pg_catalog\.btrim\(image_row\.object_key\)\) > 0/i);
  assert.match(approvalDraft, /'\^\[A-Za-z0-9\]\[A-Za-z0-9\._-\]\{0,63\}\$'/i);
  assert.match(approvalDraft, /'catalog\.listing_approved'/i);
  assert.match(approvalDraft, /'catalog\.listing_rejected'/i);
  assert.match(approvalDraft, /set search_path = ''/i);
  assert.match(approvalDraft, /revoke all on function public\.app_admin_review_listing\(uuid, text, text\)[\s\S]*from public, anon, authenticated, service_role/i);
  assert.match(approvalDraft, /grant execute on function public\.app_admin_review_listing\(uuid, text, text\)[\s\S]*to exgarasi_app/i);
  assert.match(approvalDraft, /revoke all on function public\.app_admin_approve_complete_listing\(uuid\)[\s\S]*from public, anon, authenticated, service_role/i);
  assert.match(approvalDraft, /grant execute on function public\.app_admin_approve_complete_listing\(uuid\)[\s\S]*to exgarasi_app/i);
});

test("approval route fails closed until the versioned database contract exists", () => {
  assert.match(moderationRoute, /app_admin_approve_complete_listing/);
  assert.match(moderationRoute, /sqlState === "42883" \|\| \(sqlState === "42501" && message !== "FORBIDDEN"\)/);
  assert.match(moderationRoute, /LISTING_APPROVAL_CHECKS_NOT_CONFIGURED/);
  assert.match(moderationRoute, /message === "LISTING_APPROVAL_INCOMPLETE" \? 422/);
  assert.match(moderationRoute, /app_admin_review_listing/);
  assert.match(moderationRoute, /getAdminAccess\("catalog\.moderate"\)/);
  assert.doesNotMatch(moderationRoute, /decision === "approved"[\s\S]*access\.activeRole/);
});

test("disposable SQL regression covers authorization, completeness, boundaries, and preserved rejection", () => {
  assert.match(approvalSqlFixture, /owner has approved and installed the Moderator role/i);
  assert.match(approvalSqlFixture, /begin;[\s\S]*do \$test\$/i);
  assert.match(approvalSqlFixture, /TEST_MODERATOR_APPROVAL_FAILED/i);
  assert.match(approvalSqlFixture, /TEST_MODERATOR_APPROVAL_AUDIT_MISSING/i);
  assert.match(approvalSqlFixture, /TEST_ADMIN_APPROVAL_FAILED/i);
  assert.match(approvalSqlFixture, /TEST_ADMIN_APPROVAL_AUDIT_MISSING/i);
  assert.match(approvalSqlFixture, /approval-invalid-/i);
  assert.match(approvalSqlFixture, /TEST_EXPECTED_INVALID_ROOT_SLUG_REJECTION/i);
  assert.match(approvalSqlFixture, /physical_stock = 100001/i);
  assert.match(approvalSqlFixture, /QA BAD SKU/i);
  assert.match(approvalSqlFixture, /repeat\('A', 65\)/i);
  assert.match(approvalSqlFixture, /blank_photo_listing_id, '\s+'/i);
  assert.match(approvalSqlFixture, /catalog\.listing_approved/i);
  assert.match(approvalSqlFixture, /catalog\.listing_rejected/i);
  assert.match(approvalSqlFixture, /rollback;/i);
});
