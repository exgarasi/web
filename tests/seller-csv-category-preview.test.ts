import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const commit = readFileSync(new URL("../src/app/api/seller/products/bulk/commit/route.ts", import.meta.url), "utf8");

test("CSV preview rejects vehicle-only categories and ambiguous category names", () => {
  assert.match(preview, /select c\.name, c\.slug, c\.parent_id, root\.slug as root_slug/);
  assert.match(preview, /catalogMatches/);
  assert.match(preview, /vehicleCategorySlugs/);
  assert.match(preview, /catalogMatches\.length > 1/);
  assert.match(preview, /Kategori kendaraan harus dibuat melalui alur listing kendaraan/);
});

test("CSV commit returns clear mapping and image preservation errors", () => {
  assert.match(commit, /VEHICLE_CATEGORY_NOT_SUPPORTED/);
  assert.match(commit, /CATEGORY_AMBIGUOUS/);
  assert.match(commit, /IMAGE_PRESERVATION_UNSUPPORTED/);
});

test("CSV commit authorizes an active store before fetching external images", () => {
  const authorization = commit.indexOf("await withAuthenticatedDb(async (tx, appUserId)");
  const imageFetch = commit.indexOf("const uploadedImages = await uploadImages");
  assert.ok(authorization >= 0 && imageFetch > authorization);
  assert.match(commit, /store\.status !== "active"/);
  assert.match(commit, /\["owner", "manager", "catalog"\]/);
});

test("CSV edits preserve old images and delete replaced objects only after RPC success", () => {
  const rpc = commit.indexOf("select public.seller_bulk_upsert_listing");
  const deleteOld = commit.indexOf("bucket.delete(previousImageKeys)");
  assert.ok(rpc >= 0 && deleteOld > rpc);
  assert.match(commit, /imageKeys\.length > 0 \? imageKeys : previousImageKeys/);
  assert.match(commit, /IMAGE_PRESERVATION_UNSUPPORTED/);
});

test("CSV image downloads enforce the 5 MB limit while streaming the response body", () => {
  assert.match(commit, /async function readBoundedImageBody\(response: Response\)/);
  assert.match(commit, /response\.body\.getReader\(\)/);
  assert.match(commit, /total > MAX_IMAGE_BYTES/);
  assert.match(commit, /reader\.cancel\(\)/);
  assert.doesNotMatch(commit, /response\.arrayBuffer\(\)/);
});

test("CSV image uploads verify file signatures against the declared image MIME type", () => {
  assert.match(commit, /function hasValidImageSignature\(bytes: ArrayBuffer, mime: string\)/);
  assert.match(commit, /data\[0\] === 0xff && data\[1\] === 0xd8 && data\[2\] === 0xff/);
  assert.match(commit, /data\[0\] === 0x89[\s\S]*data\[7\] === 0x0a/);
  assert.match(commit, /=== "RIFF"[\s\S]*=== "WEBP"/);
  assert.match(commit, /INVALID_IMAGE_CONTENT/);
});

test("CSV commit bounds JSON request bodies and aggregate image storage per import", () => {
  assert.match(commit, /const MAX_COMMIT_BODY_BYTES = 4 \* 1024 \* 1024/);
  assert.match(commit, /async function readBoundedJson\(request: Request\)/);
  assert.match(commit, /total > MAX_COMMIT_BODY_BYTES/);
  assert.match(commit, /const MAX_TOTAL_IMAGE_BYTES = 25 \* 1024 \* 1024/);
  assert.match(commit, /MAX_TOTAL_IMAGE_BYTES - totalImageBytes/);
  assert.match(commit, /totalImageBytes \+= uploadedImageBytes/);
});

test("CSV image URLs must use an Admin-approved hostname before preview or server fetch", () => {
  assert.match(preview, /EXGARASI_ALLOWED_IMAGE_HOSTS/);
  assert.match(commit, /EXGARASI_ALLOWED_IMAGE_HOSTS/);
  assert.match(preview, /host === allowed \|\| host\.endsWith\("\." \+ allowed\)/);
  assert.match(commit, /host === allowed \|\| host\.endsWith\("\." \+ allowed\)/);
});

test("CSV preview enforces the multipart request cap while streaming even without Content-Length", () => {
  assert.match(preview, /async function readBoundedRequestBody\(request: Request, maxBytes: number\)/);
  assert.match(preview, /request\.body\.getReader\(\)/);
  assert.match(preview, /total > maxBytes/);
  assert.match(preview, /readBoundedRequestBody\(request, MAX_FILE_BYTES \+ 128 \* 1024\)/);
  assert.match(preview, /boundedRequest\.formData\(\)/);
  assert.match(preview, /message === "REQUEST_TOO_LARGE" \? 413/);
});
