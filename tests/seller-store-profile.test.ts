import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSellerStoreDescription } from "../src/lib/seller-store-profile";

const profileApi = readFileSync(new URL("../src/app/api/seller/stores/profile/route.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");
const profileForm = readFileSync(new URL("../src/app/seller/dashboard/store-profile-manager.tsx", import.meta.url), "utf8");
const publicStore = readFileSync(new URL("../src/app/stores/[slug]/page.tsx", import.meta.url), "utf8");

test("trims and accepts a store description within the limit", () => {
  assert.deepEqual(parseSellerStoreDescription("  Toko kendaraan bekas  "), { ok: true, value: "Toko kendaraan bekas" });
  assert.deepEqual(parseSellerStoreDescription("x".repeat(2000)), { ok: true, value: "x".repeat(2000) });
});

test("allows clearing a description and rejects non-text or overlong values", () => {
  assert.deepEqual(parseSellerStoreDescription("  "), { ok: true, value: null });
  assert.deepEqual(parseSellerStoreDescription("x".repeat(2001)), { ok: false });
  assert.deepEqual(parseSellerStoreDescription(new File(["text"], "description.txt")), { ok: false });
});

test("store description is read from the existing column and updated only by store managers", () => {
  assert.match(profileApi, /s\.description/);
  assert.match(profileApi, /set description=\$\{nextDescription\}/);
  assert.match(profileApi, /member_role in \('owner','manager'\)/);
  assert.match(dashboard, /s\.description/);
  assert.match(profileForm, /body\.set\("description", description\)/);
  assert.match(profileForm, /maxLength=\{2000\}/);
  assert.match(publicStore, /store\.description/);
});

