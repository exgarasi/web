import assert from "node:assert/strict";
import test from "node:test";
import { inspectImageHeader } from "../src/lib/image-header";

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0, 0, 0, 13], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  bytes.set([width >>> 24, width >>> 16, width >>> 8, width], 16);
  bytes.set([height >>> 24, height >>> 16, height >>> 8, height], 20);
  return bytes;
}

function jpeg(width: number, height: number): Uint8Array {
  return Uint8Array.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >>> 8) & 0xff, height & 0xff,
    (width >>> 8) & 0xff, width & 0xff,
    1, 1, 0x11, 0,
    0xff, 0xd9,
  ]);
}

function webpExtended(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([22, 0, 0, 0], 4);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  bytes.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  bytes.set([10, 0, 0, 0], 16);
  const widthMinusOne = width - 1;
  const heightMinusOne = height - 1;
  bytes.set([widthMinusOne & 0xff, (widthMinusOne >>> 8) & 0xff, (widthMinusOne >>> 16) & 0xff], 24);
  bytes.set([heightMinusOne & 0xff, (heightMinusOne >>> 8) & 0xff, (heightMinusOne >>> 16) & 0xff], 27);
  return bytes;
}

test("reads dimensions from PNG, JPEG, and WebP headers", () => {
  assert.deepEqual(inspectImageHeader(png(1920, 1080)), {
    mime: "image/png", extension: "png", width: 1920, height: 1080,
  });
  assert.deepEqual(inspectImageHeader(jpeg(4032, 3024)), {
    mime: "image/jpeg", extension: "jpg", width: 4032, height: 3024,
  });
  assert.deepEqual(inspectImageHeader(webpExtended(1600, 1200)), {
    mime: "image/webp", extension: "webp", width: 1600, height: 1200,
  });
});

test("rejects image dimensions that exceed side or pixel limits", () => {
  assert.equal(inspectImageHeader(png(8001, 1)), null);
  assert.equal(inspectImageHeader(jpeg(5000, 4000)), null);
  assert.equal(inspectImageHeader(webpExtended(8192, 1024)), null);
});

test("rejects signature-only and malformed image headers", () => {
  assert.equal(inspectImageHeader(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), null);
  const malformedPng = png(10, 10);
  malformedPng[11] = 12;
  assert.equal(inspectImageHeader(malformedPng), null);
  const malformedWebp = webpExtended(10, 10);
  malformedWebp[4] = 21;
  assert.equal(inspectImageHeader(malformedWebp), null);
});

