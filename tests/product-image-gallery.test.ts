import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const detail = readFileSync(new URL("../src/app/catalog/product-detail.tsx", import.meta.url), "utf8");

test("product gallery supports selectable thumbnails and previous/next navigation", () => {
  assert.ok(detail.includes("selectedImageIndex"));
  assert.ok(detail.includes("Foto sebelumnya"));
  assert.ok(detail.includes("Foto berikutnya"));
  assert.ok(detail.includes("aria-pressed={selectedImageIndex === index}"));
  assert.ok(detail.includes("imageUrls.map((image, index)"));
});
