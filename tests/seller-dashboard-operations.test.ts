import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyInventoryAdjustmentOutcome } from "../src/lib/inventory-adjustment";

const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");
const inventoryAdjustments = readFileSync(new URL("../src/app/seller/dashboard/inventory-adjustments.tsx", import.meta.url), "utf8");
test("seller dashboard uses authenticated database reads scoped to store ownership and membership", () => {
  assert.match(dashboard, /withAuthenticatedDb\(async \(tx\)/);
  assert.equal((dashboard.match(/withAuthenticatedDb\(/g) ?? []).length, 1);
  assert.doesNotMatch(dashboard, /getCurrentUser/);
  assert.match(dashboard, /where u\.id=public\.app_current_user_id\(\)/);
  assert.match(dashboard, /isUnauthenticatedError\(error\)/);
  assert.match(dashboard, /kind: "not-seller"/);
  assert.match(dashboard, /s\.owner_user_id=\$\{user\.id\}::uuid or sm\.member_role in \('owner','manager','catalog','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','finance'\)/);
  assert.doesNotMatch(dashboard, /mock|fixture/i);
});

test("seller dashboard summarizes actionable orders, moderation, and stock states", () => {
  assert.match(dashboard, /awaiting_fulfillment/);
  assert.match(dashboard, /ready_to_ship/);
  assert.match(dashboard, /pending_review/);
  assert.match(dashboard, /out_of_stock/);
  assert.match(dashboard, /low_stock/);
  assert.match(dashboard, /Pesanan terbaru/);
  assert.match(dashboard, /Produk & moderasi/);
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active'\)/);
  assert.match(dashboard, /Dikirim: \{Number\(orderStats\?\.shipped/);
  assert.match(dashboard, /Selesai setelah konfirmasi pelanggan/);
});

test("dashboard exposes safe stock adjustment and describes payout limitations accurately", () => {
  assert.match(dashboard, /SellerInventoryAdjustments/);
  assert.match(dashboard, /Saldo tersedia dan permintaan payout belum disediakan backend/);
  assert.match(dashboard, /bukan saldo yang bisa dicairkan/);
});

test("Seller dashboard action buttons use the navy and white palette with visible focus and mobile wrapping", () => {
  assert.ok(dashboard.includes('href="/seller/catalog-products/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"'));
  assert.match(dashboard, /href="\/seller\/listings\/new" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-bulk-import" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-store-profile" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-verification" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /aria-label="Aksi cepat Seller"[\s\S]*?flex flex-wrap gap-2/);
  assert.doesNotMatch(dashboard, /href="\/seller\/catalog-products\/new" className="[^"]*bg-\[#111318\]/);
});

test("inventory adjustment list prioritizes exhausted and low-stock approved listings", () => {
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active' and coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\)<=0\)::int as out_of_stock/);
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active' and coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\) between 1 and 5\)::int as low_stock/);
  assert.match(dashboard, /where l\.status='active' and p\.moderation_status='approved' and s\.status='active'/);
  assert.match(dashboard, /order by coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\) asc,l\.updated_at desc limit 30/);
});

test("non-idempotent stock adjustments distinguish confirmed failures from unknown outcomes", () => {
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: null, bodyParsed: false, ok: false }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 503, bodyParsed: true, ok: false, error: "busy" }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: false, ok: true }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: true, ok: true, inventory: { physicalStock: "5", reservedStock: 1, availableStock: 4 } }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 409, bodyParsed: true, ok: false, error: "Stok dipesan" }), { kind: "failure", message: "Stok dipesan" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: true, ok: true, inventory: { physicalStock: 5, reservedStock: 1, availableStock: 4 } }), {
    kind: "success", inventory: { physicalStock: 5, reservedStock: 1, availableStock: 4 },
  });
  assert.match(inventoryAdjustments, /Hasil penyesuaian belum terkonfirmasi/);
  assert.match(inventoryAdjustments, /disabled=\{busyId === row\.listingId \|\| outcomeUnknown\[row\.listingId\]\}/);
  assert.match(inventoryAdjustments, /window\.location\.reload\(\)/);
});
const sellerActionSources = [
  "../src/app/seller/accept-invitation/form.tsx",
  "../src/app/seller/catalog-products/new/product-form.tsx",
  "../src/app/seller/dashboard/bulk-csv.tsx",
  "../src/app/seller/dashboard/verification-form.tsx",
  "../src/app/seller/dashboard/store-profile-manager.tsx",
  "../src/app/seller/dashboard/inventory-adjustments.tsx",
  "../src/app/seller/listings/page.tsx",
  "../src/app/seller/listings/listing-deactivate.tsx",
  "../src/app/seller/listings/new/form.tsx",
  "../src/app/seller/listings/[listingId]/edit/seller-listing-edit-form.tsx",
].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));

test("seller dashboard uses authenticated database reads scoped to store ownership and membership", () => {
  assert.match(dashboard, /withAuthenticatedDb\(async \(tx\)/);
  assert.match(dashboard, /s\.owner_user_id=\$\{user\.id\}::uuid or sm\.member_role in \('owner','manager','catalog','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','finance'\)/);
  assert.doesNotMatch(dashboard, /mock|fixture/i);
});

test("seller dashboard summarizes actionable orders, moderation, and stock states", () => {
  assert.match(dashboard, /awaiting_fulfillment/);
  assert.match(dashboard, /ready_to_ship/);
  assert.match(dashboard, /pending_review/);
  assert.match(dashboard, /out_of_stock/);
  assert.match(dashboard, /low_stock/);
  assert.match(dashboard, /Pesanan terbaru/);
  assert.match(dashboard, /Produk & moderasi/);
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active'\)/);
  assert.match(dashboard, /Dikirim: \{Number\(orderStats\?\.shipped/);
  assert.match(dashboard, /Selesai setelah konfirmasi pelanggan/);
});

test("dashboard exposes safe stock adjustment and describes payout limitations accurately", () => {
  assert.match(dashboard, /SellerInventoryAdjustments/);
  assert.match(dashboard, /Saldo tersedia dan permintaan payout belum disediakan backend/);
  assert.match(dashboard, /bukan saldo yang bisa dicairkan/);
});

test("Seller dashboard action buttons use the navy and white palette with visible focus and mobile wrapping", () => {
  assert.ok(dashboard.includes('href="/seller/catalog-products/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"'));
  assert.match(dashboard, /href="\/seller\/listings\/new" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-bulk-import" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-store-profile" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /href="#seller-verification" className="[^"]*bg-brand-primary[^"]*!text-white/);
  assert.match(dashboard, /aria-label="Aksi cepat Seller"[\s\S]*?flex flex-wrap gap-2/);
  assert.doesNotMatch(dashboard, /href="\/seller\/catalog-products\/new" className="[^"]*bg-\[#111318\]/);
});

test("Seller non-payment and non-shipping actions use the accessible brand button palette", () => {
  for (const source of sellerActionSources) {
    assert.match(source, /bg-brand-primary/);
    assert.match(source, /!text-white/);
    assert.match(source, /focus-visible:outline-\[#008EFF\]/);
    assert.doesNotMatch(source, /bg-\[#111318\]|bg-gray-950/);
  }
  assert.match(sellerActionSources[1], /file:bg-brand-primary file:text-white/);
  assert.match(sellerActionSources[2], /file:bg-brand-primary file:text-white/);
  assert.match(sellerActionSources[8], /file:bg-brand-primary file:text-white/);
  assert.match(sellerActionSources[9], /file:bg-brand-primary file:text-white/);
  assert.match(sellerActionSources[9], /pointer-events-none/);
  assert.match(sellerActionSources[8], /flex flex-wrap gap-3/);
});

test("inventory adjustment list prioritizes exhausted and low-stock approved listings", () => {
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active' and coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\)<=0\)::int as out_of_stock/);
  assert.match(dashboard, /count\(\*\) filter \(where l\.status='active' and p\.moderation_status='approved' and s\.status='active' and coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\) between 1 and 5\)::int as low_stock/);
  assert.match(dashboard, /where l\.status='active' and p\.moderation_status='approved' and s\.status='active'/);
  assert.match(dashboard, /order by coalesce\(i\.available_stock,i\.physical_stock-i\.reserved_stock,0\) asc,l\.updated_at desc limit 30/);
});

test("non-idempotent stock adjustments distinguish confirmed failures from unknown outcomes", () => {
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: null, bodyParsed: false, ok: false }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 503, bodyParsed: true, ok: false, error: "busy" }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: false, ok: true }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: true, ok: true, inventory: { physicalStock: "5", reservedStock: 1, availableStock: 4 } }), { kind: "unknown" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 409, bodyParsed: true, ok: false, error: "Stok dipesan" }), { kind: "failure", message: "Stok dipesan" });
  assert.deepEqual(classifyInventoryAdjustmentOutcome({ status: 200, bodyParsed: true, ok: true, inventory: { physicalStock: 5, reservedStock: 1, availableStock: 4 } }), {
    kind: "success", inventory: { physicalStock: 5, reservedStock: 1, availableStock: 4 },
  });
  assert.match(inventoryAdjustments, /Hasil penyesuaian belum terkonfirmasi/);
  assert.match(inventoryAdjustments, /disabled=\{busyId === row\.listingId \|\| outcomeUnknown\[row\.listingId\]\}/);
  assert.match(inventoryAdjustments, /window\.location\.reload\(\)/);
});
