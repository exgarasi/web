import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { filterModerationQueue, matchesModerationFilter } from "../src/lib/admin-moderation-queue";
import { parseAdminAuditFilters } from "../src/lib/admin-audit-filter";

const root = new URL("../", import.meta.url);
const catalogPage = readFileSync(new URL("src/app/admin/catalog/page.tsx", root), "utf8");
const moderationUi = readFileSync(new URL("src/app/admin/catalog/listing-moderation.tsx", root), "utf8");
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
  assert.match(catalogPage, /resolvePublicImageUrl\(item\.image_key/);
});

test("audit history filters stay usable on narrow screens and disclose the result cap", () => {
  assert.match(auditPage, /flex flex-col gap-3[^\"]*sm:flex-row/);
  assert.match(auditPage, /w-full min-w-0 flex-1[^\"]*sm:min-w-64/);
  assert.match(auditPage, /maxLength=\{36\}/);
  assert.match(auditPage, /rows\.length === 300/);
  assert.match(auditPage, /maksimum 300 entri terbaru/i);
  assert.match(auditPage, /<time dateTime=\{String\(row\.created_at\)\}/);
});
