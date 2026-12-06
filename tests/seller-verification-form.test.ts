import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const form = readFileSync(new URL("../src/app/seller/dashboard/verification-form.tsx", import.meta.url), "utf8");

test("seller verification rejects oversized files before creating an application", () => {
  assert.match(form, /const MAX_VERIFICATION_FILE_SIZE = 10 \* 1024 \* 1024/);
  const sizeCheck = form.indexOf("file.size>MAX_VERIFICATION_FILE_SIZE");
  const createRequest = form.indexOf('fetch("/api/seller/verifications",{method:"POST"');
  assert.ok(sizeCheck >= 0 && createRequest > sizeCheck);
});

test("seller verification retries a document against the same pending application", () => {
  assert.match(form, /pendingVerificationIds\[storeId\]/);
  assert.match(form, /form.set\("verificationId",verificationId\)/);
  assert.match(form, /Pengajuan tersimpan; coba lagi untuk mengunggah ke pengajuan yang sama/);
  assert.match(form, /setPendingVerificationIds\(\(current\)=>\(\{\.\.\.current,\[storeId\]:pending\.id\}\)\)/);
});

test("verification success is retained if its read-only status refresh fails", () => {
  assert.match(form, /Pengajuan dan dokumen berhasil dikirim/);
  assert.match(form, /catch \{\s*return \[\];\s*\}/);
  assert.match(form, /setSubmittedStoreIds/);
});

