import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canReadAdminInventory } from "../src/lib/admin-inventory-access";

test("platform inventory visibility is limited to Admin and Super Admin", () => {
  assert.equal(canReadAdminInventory(["admin"]), true);
  assert.equal(canReadAdminInventory(["super_admin"]), true);
  assert.equal(canReadAdminInventory(["moderator"]), false);
  assert.equal(canReadAdminInventory(["finance"]), false);
  assert.equal(canReadAdminInventory(["buyer", "seller"]), false);
});

test("Admin inventory search is bounded and stock filter is allowlisted and read-only", () => {
  const page = readFileSync(new URL("../src/app/admin/inventory/page.tsx", import.meta.url), "utf8");
  assert.match(page, /params\.q === "string" \? params\.q\.trim\(\)\.slice\(0, 80\) : ""/);
  assert.match(page, /params\.stock === "in_stock" \|\| params\.stock === "out_of_stock"/);
  assert.match(page, /coalesce\(l\.title_override, p\.title\) ilike \$\{searchPattern\}::text/);
  assert.match(page, /l\.seller_sku ilike \$\{searchPattern\}::text/);
  assert.match(page, /s\.name ilike \$\{searchPattern\}::text/);
  assert.match(page, /stock !== "out_of_stock"\} or coalesce\(i\.available_stock/);
  assert.match(page, /stock !== "in_stock"\} or coalesce\(i\.available_stock/);
  assert.match(page, /Mutasi stok tidak dipengaruhi filter\./);
});

