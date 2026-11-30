import assert from "node:assert/strict";
import test from "node:test";
import { isResendQuotaOrRateLimit } from "../src/lib/email-errors";

test("uses Brevo fallback for rate limits and known quota errors", () => {
  assert.equal(isResendQuotaOrRateLimit(429, null, ""), true);
  assert.equal(isResendQuotaOrRateLimit(400, "daily_quota_exceeded", ""), true);
  assert.equal(isResendQuotaOrRateLimit(400, null, "Monthly limit exceeded"), true);
});

test("does not use Brevo fallback for unrelated provider errors", () => {
  assert.equal(isResendQuotaOrRateLimit(401, "invalid_api_key", "Invalid API key"), false);
});
