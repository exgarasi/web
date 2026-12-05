import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeAuditMetadata } from "../src/lib/admin-audit-sanitizer";

test("removes nested contact, credential, payment-card, and document fields", () => {
  const sanitized = sanitizeAuditMetadata({
    action: "admin.updated",
    supportEmail: "contact@example.test",
    nested: {
      phone_number: "+6200000000",
      accessToken: "secret-token",
      review_note: "private note",
      documentUrl: "https://example.test/private.pdf",
      card_number: "0000-0000-0000-0000",
      changed: true,
    },
  });

  assert.deepEqual(sanitized, { action: "admin.updated", nested: { changed: true } });
});

test("sanitizes objects inside arrays and preserves unrelated words", () => {
  assert.deepEqual(
    sanitizeAuditMetadata([{ accountStatus: "active", email: "private@example.test" }, { discarded: false }]),
    [{ accountStatus: "active" }, { discarded: false }],
  );
});

test("bounds nested metadata depth and collection size", () => {
  const deep: Record<string, unknown> = {};
  let current = deep;
  for (let index = 0; index < 15; index += 1) {
    current[`level${index}`] = true;
    if (index < 14) {
      const child: Record<string, unknown> = {};
      current.child = child;
      current = child;
    }
  }
  const sanitizedDeep = sanitizeAuditMetadata(deep) as Record<string, unknown>;
  let cursor: Record<string, unknown> = sanitizedDeep;
  for (let index = 0; index < 11; index += 1) cursor = cursor.child as Record<string, unknown>;
  assert.equal(cursor.child, "[truncated]");

  const sanitizedWide = sanitizeAuditMetadata(Object.fromEntries(Array.from({ length: 105 }, (_, index) => [`field${index}`, index]))) as Record<string, unknown>;
  assert.equal(Object.keys(sanitizedWide).length, 100);
  assert.equal("field100" in sanitizedWide, false);
});
