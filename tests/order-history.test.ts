import test from "node:test";
import assert from "node:assert/strict";
import {
  formatOrderHistoryCurrency,
  formatOrderHistoryDate,
  ORDER_HISTORY_PAGE_SIZE,
  parseOrderHistoryPage,
  sliceOrderHistoryPage,
} from "../src/lib/order-history";

test("order history page parser safely handles pagination query values", () => {
  assert.equal(parseOrderHistoryPage(undefined), 1);
  assert.equal(parseOrderHistoryPage("3"), 3);
  assert.equal(parseOrderHistoryPage(["2", "9"]), 2);
  assert.equal(parseOrderHistoryPage("0"), 1);
  assert.equal(parseOrderHistoryPage("1e3"), 1);
  assert.equal(parseOrderHistoryPage("10000"), 1);
});

test("order history pagination shows at most 20 rows and detects a following page", () => {
  const rows = Array.from({ length: ORDER_HISTORY_PAGE_SIZE + 1 }, (_, index) => index);
  const page = sliceOrderHistoryPage(rows);

  assert.equal(page.orders.length, ORDER_HISTORY_PAGE_SIZE);
  assert.equal(page.hasNextPage, true);
  assert.deepEqual(sliceOrderHistoryPage(rows.slice(0, ORDER_HISTORY_PAGE_SIZE)), {
    orders: rows.slice(0, ORDER_HISTORY_PAGE_SIZE),
    hasNextPage: false,
  });
});

test("order history formatting localizes display while preserving transaction currency", () => {
  assert.equal(formatOrderHistoryCurrency(125_000, "IDR", "en"), "IDR 125,000");
  assert.equal(formatOrderHistoryCurrency(12.5, "USD", "id"), "US$12,50");
  assert.equal(formatOrderHistoryCurrency(12.5, "USD", "en"), "$12.50");
  assert.equal(formatOrderHistoryCurrency(12.5, "bad", "en"), "12.5 bad");
});

test("order history dates follow the selected interface language", () => {
  const date = "2026-12-06T12:34:00.000Z";
  assert.equal(formatOrderHistoryDate(date, "id"), new Date(date).toLocaleString("id-ID"));
  assert.equal(formatOrderHistoryDate(date, "en"), new Date(date).toLocaleString("en-US"));
});
