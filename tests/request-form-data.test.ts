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

test("rejects a native over-limit multipart request before parsing", async () => {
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

test("rejects controlled multipart streams over the limit and cancels the reader", async () => {
  // Use a controlled stream so byte-limit cancellation is observable without
  // depending on an encoder's behavior after the request is aborted.
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array(1024));
    },
    cancel() {
      cancelled = true;
    },
  });
  const requestInit: RequestInit = {
    method: "POST",
    headers: { "content-type": "multipart/form-data; boundary=test-boundary" },
    body,
  };
  Object.assign(requestInit, { duplex: "half" });
  const request = new Request("https://example.test/upload", requestInit);

  await assert.rejects(
    readMultipartFormDataWithinLimit(request, 256),
    /REQUEST_BODY_TOO_LARGE/,
  );
  assert.equal(cancelled, true);
});

test("rejects chunked multipart bodies over the limit without Content-Length", async () => {
  const request = {
    headers: new Headers({ "content-type": "multipart/form-data; boundary=test-boundary" }),
    body: new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(1024)); },
    }),
  } as Request;

  assert.equal(request.headers.get("content-length"), null);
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
