import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ADMIN_BULK_APPROVAL_LIMIT, filterModerationQueue, getListingApprovalIssues, hasAtomicListingApprovalRole, matchesModerationFilter } from "../src/lib/admin-moderation-queue";
import { parseAdminAuditFilters } from "../src/lib/admin-audit-filter";

const root = new URL("../", import.meta.url);
const catalogPage = readFileSync(new URL("src/app/admin/catalog/page.tsx", root), "utf8");
const moderationUi = readFileSync(new URL("src/app/admin/catalog/listing-moderation.tsx", root), "utf8");
const moderationRoute = readFileSync(new URL("src/app/api/admin/catalog/[listingId]/moderation/route.ts", root), "utf8");
const auditPage = readFileSync(new URL("src/app/admin/audit/page.tsx", root), "utf8");

const queue = [
  { id: "1", title: "Mobilanananan", sku: "SKU-1", storeName: "Seller A", status: "active", moderationStatus: "approved" },
  { id: "2", title: "Diecast Model", sku: "SKU-2", storeName: "Seller B", status: "pending_review", moderationStatus: "pending" },
  { id: "3", title: "Rejected listing", sku: "SKU-3", storeName: "Seller C", status: "rejected", moderationStatus: "rejected" },
];

test("moderation queue filters only the provided bounded rows and supports content lookup", () => {
  assert.deepEqual(filterModerationQueue(queue, "approved", "mobilanananan").map((item) => item.id), ["1"]);
  assert.deepEqual(filterModerationQueue(queue, "pending", "SKU-2").map((item) => item.id), ["2"]);
  assert.deepEqual(filterModerationQueue(queue, "all", "seller c").map((item) => item.id), ["3"]);
  assert.deepEqual(filterModerationQueue(queue, "all", "not found"), []);
});

test("only pending listings can be approved or rejected by the existing moderation flow", () => {
  assert.equal(matchesModerationFilter(queue[1], "pending"), true);
  assert.equal(matchesModerationFilter(queue[0], "pending"), false);
  assert.equal(matchesModerationFilter(queue[0], "approved"), true);
});

test("listing approval requires the existing catalog fields and at least one saved photo", () => {
  const complete = {
    title: "Diecast model",
    sku: "SKU-2026-1",
    storeStatus: "active",
    price: "125000",
    currency: "IDR",
    condition: "new",
    stock: 3,
    categoryId: "123e4567-e89b-42d3-a456-426614174000",
    categoryStatus: "active" as const,
    imageKey: "seller-media/store/photo.webp",
  };
  assert.deepEqual(getListingApprovalIssues(complete), []);
  assert.deepEqual(getListingApprovalIssues({ ...complete, price: "9223372036854775807" }), []);

  const missingFields = [
    { ...complete, title: " " },
    { ...complete, storeStatus: "suspended" },
    { ...complete, sku: "bad sku" },
    { ...complete, price: "0" },
    { ...complete, price: "not a price" },
    { ...complete, price: "9223372036854775808" },
    { ...complete, currency: "EUR" },
    { ...complete, condition: "unknown" },
    { ...complete, stock: -1 },
    { ...complete, categoryId: null },
    { ...complete, categoryStatus: "inactive" as const },
    { ...complete, categoryStatus: "non_buyer" as const },
    { ...complete, categoryStatus: "unknown" as const },
    { ...complete, imageKey: null },
  ];
  for (const item of missingFields) assert.ok(getListingApprovalIssues(item).length > 0);
});

test("server-checked listing approval is available to Admin, Super Admin, and Moderator", () => {
  assert.equal(hasAtomicListingApprovalRole(["admin"]), true);
  assert.equal(hasAtomicListingApprovalRole(["super_admin"]), true);
  assert.equal(hasAtomicListingApprovalRole(["moderator"]), true);
  assert.equal(hasAtomicListingApprovalRole(["finance"]), false);
  assert.equal(hasAtomicListingApprovalRole([]), false);
});

test("bulk approval is limited, confirmed, per-listing, and reports partial or unknown outcomes", () => {
  assert.equal(ADMIN_BULK_APPROVAL_LIMIT, 25);
  assert.match(moderationUi, /canBulkApprove \? <section aria-label="Persetujuan listing massal"/);
  assert.match(moderationUi, /selectedItems\.slice\(0, ADMIN_BULK_APPROVAL_LIMIT\)/);
  assert.match(moderationUi, /eligibleForBulk = visibleListings\.filter/);
  assert.match(moderationUi, /setQuery\(event\.target\.value\); setSelectedForBulk\(\{\}\)/);
  assert.match(moderationUi, /setFilter\(event\.target\.value as ModerationQueueFilter\); setSelectedForBulk\(\{\}\)/);
  assert.match(moderationUi, /window\.confirm\(`Setujui \$\{selected\.length\} listing/);
  assert.match(moderationUi, /for \(const item of selected\)/);
  assert.match(moderationUi, /state: "unknown"/);
  assert.match(moderationUi, /hasil dapat sebagian berhasil/);
  assert.match(moderationUi, /Batas batch ini hanya berlaku pada antarmuka/);
  assert.match(moderationUi, /router\.refresh\(\)/);
  assert.match(moderationUi, /decision: "approved"/);
  assert.match(moderationUi, /payload\?\.moderation\?\.listing_id === item\.id && payload\.moderation\.decision === "approved"/);
  assert.match(moderationUi, /Respons server tidak dapat dipastikan/);
});

test("audit filters accept only a UUID resource and the catalog domain", () => {
  assert.deepEqual(parseAdminAuditFilters({ domain: ["catalog", "all"], resourceId: "123e4567-e89b-42d3-a456-426614174000" }), {
    domain: "catalog",
    requestedResourceId: "123e4567-e89b-42d3-a456-426614174000",
    resourceId: "123e4567-e89b-42d3-a456-426614174000",
    invalidResourceId: false,
  });
  assert.equal(parseAdminAuditFilters({ domain: "other", resourceId: "not-an-id" }).domain, "all");
  assert.equal(parseAdminAuditFilters({ resourceId: "not-an-id" }).resourceId, null);
  assert.equal(parseAdminAuditFilters({ resourceId: "not-an-id" }).invalidResourceId, true);
});

test("moderation audit links are permission-gated and audit history stays read-only", () => {
  assert.match(catalogPage, /roleHasPermission\(role, "audit\.read"\)/);
  assert.match(moderationUi, /canReadAudit \? <Link/);
  assert.match(auditPage, /getAdminAccess\("audit\.read"\)/);
  assert.match(auditPage, /a\.resource_id=\$\{resourceId\}::uuid/);
  assert.doesNotMatch(auditPage, /\b(insert|update|delete)\s+into\s+public\./i);
  assert.doesNotMatch(moderationUi, /decision: "suspended"|decision: "restored"/);
  assert.match(moderationUi, /aria-expanded=\{Boolean\(expanded\[item\.id\]\)\}/);
  assert.match(moderationUi, /item\.condition/);
  assert.match(moderationUi, /item\.imageUrl \? <Image/);
  assert.match(moderationUi, /approvalIssuesForItem = pending && canReadFullDetails \? approvalIssues\(item\) : \[\]/);
  assert.match(moderationUi, /if \(decision === "approved" && !canApproveListing\)/);
  assert.match(moderationUi, /approvalChecksUnavailable = pending && canApproveListing && !canReadFullDetails/);
  assert.match(moderationUi, /disabled=\{!canApproveListing \|\| bulkBusy \|\| busy === item\.id \|\| approvalIssuesForItem\.length > 0\}/);
  assert.match(moderationUi, /Kelengkapan diperiksa oleh server saat persetujuan/);
  assert.match(moderationUi, /canApproveListing: boolean/);
  assert.match(moderationUi, /Belum dapat disetujui/);
  assert.match(moderationUi, /Persetujuan dibuka setelah semua data dapat diverifikasi oleh server Admin/);
  assert.match(moderationUi, /decision === "approved"/);
  assert.match(catalogPage, /resolvePublicImageUrl\(item\.image_key/);
  assert.match(catalogPage, /hasPhoto: Boolean\(item\.image_key\)/);
  assert.match(catalogPage, /canReadCategoryStatus = roles\.some/);
  assert.match(catalogPage, /category_id::text as category_id/);
  assert.match(catalogPage, /category_vertical === "automotive"/);
  assert.match(catalogPage, /category_slug[\s\S]*startsWith\("catalog-"\)/);
  assert.match(catalogPage, /root_vertical === "automotive"/);
  assert.match(catalogPage, /root_slug[\s\S]*startsWith\("catalog-"\)/);
  assert.match(catalogPage, /join public\.stores s on s\.id = l\.store_id/);
  assert.match(catalogPage, /storeStatus: String\(row\.store_status/);
  assert.match(catalogPage, /categoryId: item\.categoryCheck\.id/);
  assert.match(moderationRoute, /getAdminAccess\("catalog\.moderate"\)/);
  assert.match(moderationRoute, /getAdminAccess\("catalog\.moderate"\)/);
  assert.match(moderationRoute, /from public\.app_admin_approve_complete_listing\(/);
  assert.match(moderationRoute, /from public\.app_admin_review_listing\(/);
  assert.match(moderationRoute, /sqlState === "42883"/);
  assert.doesNotMatch(moderationRoute, /for update|for share/i);
  assert.doesNotMatch(moderationRoute, /hasAtomicListingApprovalRole/);
});

test("audit history filters stay usable on narrow screens and disclose the result cap", () => {
  assert.match(auditPage, /flex flex-col gap-3[^\"]*sm:flex-row/);
  assert.match(auditPage, /w-full min-w-0 flex-1[^\"]*sm:min-w-64/);
  assert.match(auditPage, /maxLength=\{36\}/);
  assert.match(auditPage, /rows\.length === 300/);
  assert.match(auditPage, /maksimum 300 entri terbaru/i);
  assert.match(auditPage, /<time dateTime=\{String\(row\.created_at\)\}/);
});
