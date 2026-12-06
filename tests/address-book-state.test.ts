import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getAddressBookLoadState } from "../src/lib/address-book-state";

const addressBook = readFileSync(new URL("../src/app/account/addresses/address-book.tsx", import.meta.url), "utf8");

test("address book distinguishes loading, load failure, confirmed empty, and populated states", () => {
  assert.equal(getAddressBookLoadState(true, "", 0), "loading");
  assert.equal(getAddressBookLoadState(false, "Network error", 0), "error");
  assert.equal(getAddressBookLoadState(false, "", 0), "empty");
  assert.equal(getAddressBookLoadState(false, "", 2), "list");
});

test("failed initial address loads offer retry and prevent treating unknown data as empty", () => {
  assert.match(addressBook, /getAddressBookLoadState\(loading,loadError,items\.length\)==="error"/);
  assert.match(addressBook, /Daftar alamat belum dapat dimuat/);
  assert.match(addressBook, /onClick=\{\(\)=>void load\(\)\}/);
  assert.match(addressBook, /disabled=\{busy\|\|loading\|\|\(!!loadError&&items\.length===0\)/);
  assert.match(addressBook, /cache:"no-store"/);
});

test("address list remains visible when a background refresh fails", () => {
  assert.equal(getAddressBookLoadState(false, "Refresh failed", 2), "list");
  assert.match(addressBook, /loadError&&items\.length>0/);
});
