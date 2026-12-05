import test from "node:test";
import assert from "node:assert/strict";
import { readSellerJsonBody } from "../src/lib/seller-json";

function requestFrom(chunks: Uint8Array[], contentLength: string | null = null) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  return {
    headers: { get: (name: string) => name.toLowerCase() === "content-length" ? contentLength : null },
    body,
  } as unknown as Request;
}

test("reads valid JSON within the byte limit across multiple chunks", async () => {
  const encoder = new TextEncoder();
  const result = await readSellerJsonBody(requestFrom([encoder.encode('{"sub'), encoder.encode('OrderId":"abc"}')]), 64);
  assert.deepEqual(result, { ok: true, value: { subOrderId: "abc" } });
});

test("rejects an oversized streamed body without Content-Length", async () => {
  const encoder = new TextEncoder();
  const result = await readSellerJsonBody(requestFrom([encoder.encode('{"description":"'), encoder.encode("x".repeat(40)), encoder.encode('"}')]), 32);
  assert.deepEqual(result, { ok: false, error: "too_large" });
});

test("rejects a declared oversized body before reading it", async () => {
  const result = await readSellerJsonBody(requestFrom([], "33"), 32);
  assert.deepEqual(result, { ok: false, error: "too_large" });
});

test("rejects invalid JSON and invalid UTF-8", async () => {
  assert.deepEqual(await readSellerJsonBody(requestFrom([new TextEncoder().encode("{")]), 32), { ok: false, error: "invalid" });
  assert.deepEqual(await readSellerJsonBody(requestFrom([new Uint8Array([0xff])]), 32), { ok: false, error: "invalid" });
});

