import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../database/0037_admin_listing_moderation.sql", import.meta.url),
  "utf8",
);
const approvalMigration = readFileSync(
  new URL("../database/0052_admin_listing_approval_completeness.sql", import.meta.url),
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
const moderatorRoleMigration = readFileSync(
  new URL("../database/0051_admin_moderator_role.sql", import.meta.url),
  "utf8",
);
const moderatorRoleFixture = readFileSync(
  new URL("../database/tests/admin_moderator_role_migration_rollback.sql", import.meta.url),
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

test("Moderator role migration is forward-only, narrow, and covered by rollback fixture", () => {
  assert.match(moderatorRoleMigration, /EXPECTED_USER_ROLES_ROLE_CHECK_MISMATCH/i);
  assert.match(moderatorRoleMigration, /DROP CONSTRAINT user_roles_role_check/i);
  assert.doesNotMatch(moderatorRoleMigration, /DROP CONSTRAINT IF EXISTS/i);
  assert.match(moderatorRoleMigration, /CHECK \(role IN \('buyer','seller','admin','super_admin','support','moderator'\)\)/i);
  assert.doesNotMatch(moderatorRoleMigration, /'finance'/i);
  assert.match(moderatorRoleFixture, /BEGIN;[\s\S]*VALUES \(test_user_id, 'moderator'\)[\s\S]*'finance'[\s\S]*ROLLBACK;/i);
  assert.match(moderatorRoleFixture, /TEST_FINANCE_ROLE_SHOULD_REMAIN_REJECTED/i);
  assert.match(moderatorRoleFixture, /Never run against EXGARASI-dev or Production/i);
  assert.match(moderatorRoleFixture, /EXPECTED_USER_ROLES_ROLE_CHECK_MISMATCH/i);
  assert.match(moderatorRoleFixture, /DROP CONSTRAINT user_roles_role_check/i);
});

test("0052 validates complete buyer-visible catalog data under database row locks", () => {
  assert.match(approvalMigration, /EXPECTED_MODERATOR_ROLE_CHECK_MISMATCH/i);
  assert.match(approvalMigration, /requested_review_note text default null/i);
  assert.match(approvalMigration, /for update of l, p, s/i);
  assert.match(approvalMigration, /category_row\.is_active[\s\S]*category_row\.vertical <> 'automotive'/i);
  assert.match(approvalMigration, /category_row\.slug not like 'catalog-%'/i);
  assert.match(approvalMigration, /root_row\.parent_id is not null[\s\S]*root_row\.is_active[\s\S]*root_row\.vertical <> 'automotive'[\s\S]*root_row\.slug not like 'catalog-%'/i);
  assert.match(approvalMigration, /from public\.inventories i[\s\S]*for update/i);
  assert.match(approvalMigration, /from public\.listing_images li[\s\S]*for share/i);
  assert.match(approvalMigration, /listing_approval_incomplete/i);
  assert.match(approvalMigration, /listing_image_required/i);
  assert.match(approvalMigration, /ur\.role in \('admin', 'super_admin', 'moderator'\)/i);
  assert.doesNotMatch(approvalMigration, /requested_decision = 'approved'[\s\S]{0,200}ur\.role in \('admin', 'super_admin'\)/i);
  assert.match(approvalMigration, /inventory_row\.physical_stock > 100000/i);
  assert.match(approvalMigration, /btrim\(coalesce\(listing_row\.seller_sku, ''\)\) !~ '\^\[A-Za-z0-9\]\[A-Za-z0-9\._-\]\{0,63\}\$'/i);
  assert.match(approvalMigration, /length\(pg_catalog\.btrim\(image_row\.object_key\)\) > 0/i);
  assert.match(approvalMigration, /'\^\[A-Za-z0-9\]\[A-Za-z0-9\._-\]\{0,63\}\$'/i);
  assert.match(approvalMigration, /'catalog\.listing_approved'/i);
  assert.match(approvalMigration, /'catalog\.listing_rejected'/i);
  assert.match(approvalMigration, /set search_path = ''/i);
  assert.match(approvalMigration, /revoke all on function public\.app_admin_review_listing\(uuid, text, text\)[\s\S]*from public, anon, authenticated;/i);
  assert.match(approvalMigration, /grant execute on function public\.app_admin_review_listing\(uuid, text, text\)[\s\S]*to exgarasi_app/i);
  assert.match(approvalMigration, /revoke all on function public\.app_admin_approve_complete_listing\(uuid\)[\s\S]*from public, anon, authenticated;/i);
  assert.match(approvalMigration, /grant execute on function public\.app_admin_approve_complete_listing\(uuid\)[\s\S]*to exgarasi_app/i);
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
  assert.match(approvalSqlFixture, /after 0051 and 0052/i);
  assert.match(approvalSqlFixture, /begin;[\s\S]*do \$test\$/i);
  assert.match(approvalSqlFixture, /TEST_MODERATOR_APPROVAL_FAILED/i);
  assert.match(approvalSqlFixture, /TEST_MODERATOR_APPROVAL_AUDIT_MISSING/i);
  assert.match(approvalSqlFixture, /TEST_ADMIN_APPROVAL_FAILED/i);
  assert.match(approvalSqlFixture, /TEST_ADMIN_APPROVAL_AUDIT_MISSING/i);
  assert.match(approvalSqlFixture, /TEST_EXPECTED_INVALID_ROOT_SLUG_REJECTION/i);
  assert.match(approvalSqlFixture, /TEST_EXPECTED_CHILD_WITH_INVALID_ROOT_SLUG_REJECTION/i);
  assert.match(approvalSqlFixture, /physical_stock = 100001/i);
  assert.match(approvalSqlFixture, /QA BAD SKU/i);
  assert.match(approvalSqlFixture, /repeat\('A', 65\)/i);
  assert.match(approvalSqlFixture, /blank_photo_listing_id, '\s+'/i);
  assert.match(approvalSqlFixture, /catalog\.listing_approved/i);
  assert.match(approvalSqlFixture, /catalog\.listing_rejected/i);
  assert.match(approvalSqlFixture, /rollback;/i);
});

