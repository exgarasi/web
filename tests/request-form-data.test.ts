import test from "node:test";
import assert from "node:assert/strict";
import { readMultipartFormDataWithinLimit } from "../src/lib/request-form-data";

test("parses multipart form data within the configured request limit", async () => {
  const form = new FormData();
  form.set("orderId", "order-123");
  form.append("file", new Blob(["proof-image"], { type: "image/png" }), "proof.png");
  const request = new Request("https://example.test/upload", { method: "POST", body: form });

  const parsed = await readMultipartFormDataWithinLimit(request, 4096);
  assert.equal(parsed.get("orderId"), "order-123");
  assert.equal((parsed.get("file") as File).name, "proof.png");
});

test("rejects multipart bodies that exceed the streaming limit", async () => {
  // A native Request with an explicit multipart content type keeps this test
  // deterministic while exercising the over-limit guard before form parsing.
  const request = new Request("https://example.test/upload", {
    method: "POST",
    headers: { "content-type": "multipart/form-data; boundary=test-boundary" },
    body: new Uint8Array(1024),
  });

  await assert.rejects(
    readMultipartFormDataWithinLimit(request, 256),
    /REQUEST_BODY_TOO_LARGE/,
  );
});

test("rejects chunked multipart bodies that exceed the streaming limit without Content-Length", async () => {
  const request = {
    headers: new Headers({ "content-type": "multipart/form-data; boundary=test-boundary" }),
    body: new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(1024)); },
    }),
  } as Request;

  await assert.rejects(
    readMultipartFormDataWithinLimit(request, 256),
    /REQUEST_BODY_TOO_LARGE/,
  );
});

test("rejects non-multipart request bodies", async () => {
  const request = new Request("https://example.test/upload", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "not multipart",
  });

  await assert.rejects(
    readMultipartFormDataWithinLimit(request, 1024),
    /INVALID_MULTIPART_REQUEST/,
  );
});

