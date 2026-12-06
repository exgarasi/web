import assert from "node:assert/strict";
import test from "node:test";
import { canReadAdminInventory } from "../src/lib/admin-inventory-access";

test("platform inventory visibility is limited to Admin and Super Admin", () => {
  assert.equal(canReadAdminInventory(["admin"]), true);
  assert.equal(canReadAdminInventory(["super_admin"]), true);
  assert.equal(canReadAdminInventory(["moderator"]), false);
  assert.equal(canReadAdminInventory(["finance"]), false);
  assert.equal(canReadAdminInventory(["buyer", "seller"]), false);
});
