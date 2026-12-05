import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSellerListingId } from "../src/lib/seller-listing-deactivation";

const route = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/deactivate/route.ts", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/seller/listings/page.tsx", import.meta.url), "utf8");
const action = readFileSync(new URL("../src/app/seller/listings/listing-deactivate.tsx", import.meta.url), "utf8");

test("accepts a valid listing UUID and rejects invalid identifiers", () => {
  const id = "b4c6a1d2-3e4f-4a5b-8c6d-7e8f90123456";
  assert.equal(parseSellerListingId(id), id);
  assert.equal(parseSellerListingId("not-an-id"), null);
  assert.equal(parseSellerListingId(null), null);
});

test("deactivation archives only the requested listing for an authorized store member", () => {
  assert.match(route, /update public\.listings l/);
  assert.match(route, /set status='archived'/);
  assert.match(route, /s\.owner_user_id=public\.app_current_user_id\(\)/);
  assert.match(route, /sm\.member_role in \('owner','manager','catalog'\)/);
  assert.match(route, /LISTING_NOT_FOUND/);
  assert.doesNotMatch(route, /delete from public\.listings/i);
});

test("listing page offers a confirmed archive action only to catalog managers", () => {
  assert.match(page, /can_manage_listing/);
  assert.match(page, /String\(row\.status\) !== "archived"/);
  assert.match(action, /window\.confirm/);
  assert.match(action, /pesanan yang sudah dibuat tetap diproses/);
  assert.match(action, /router\.refresh\(\)/);
});

