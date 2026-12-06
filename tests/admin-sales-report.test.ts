import assert from "node:assert/strict";
import test from "node:test";
import { canReadAdminSales, parseAdminSalesDateRange } from "../src/lib/admin-sales-report";

test("sales access only exposes marketplace aggregates to Admin and Super Admin", () => {
  assert.equal(canReadAdminSales(["admin"]), true);
  assert.equal(canReadAdminSales(["super_admin"]), true);
  assert.equal(canReadAdminSales(["finance"]), false);
  assert.equal(canReadAdminSales(["moderator"]), false);
  assert.equal(canReadAdminSales(["buyer", "seller"]), false);
});

test("sales date range defaults to the current UTC month and ignores duplicate query values", () => {
  const now = new Date("2026-12-06T15:00:00.000Z");
  assert.deepEqual(parseAdminSalesDateRange(undefined, undefined, now), {
    range: { from: "2026-12-01", to: "2026-12-06" }, error: null,
  });
  assert.deepEqual(parseAdminSalesDateRange(["2026-11-01", "2026-12-01"], "2026-11-30", now), {
    range: { from: "2026-11-01", to: "2026-11-30" }, error: null,
  });
});

test("sales date range rejects impossible, reversed, and oversized ranges safely", () => {
  const now = new Date("2026-12-06T15:00:00.000Z");
  const fallback = { from: "2026-12-01", to: "2026-12-06" };
  assert.deepEqual(parseAdminSalesDateRange("2026-02-30", "2026-03-01", now), {
    range: fallback, error: "Pilih rentang tanggal yang valid.",
  });
  assert.equal(parseAdminSalesDateRange("2026-12-07", "2026-12-06", now).error, "Tanggal awal harus sebelum atau sama dengan tanggal akhir.");
  assert.equal(parseAdminSalesDateRange("2025-12-01", "2026-12-02", now).error, "Rentang laporan maksimal 366 hari.");
});
