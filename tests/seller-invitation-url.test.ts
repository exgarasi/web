import assert from "node:assert/strict";
import test from "node:test";
import { resolveSellerInvitationBaseUrl } from "../src/lib/seller-invitation-url";

test("uses the canonical origin from a trusted production request", () => {
  const result = resolveSellerInvitationBaseUrl("https://exgarasi.id/api/admin/seller-invitations");
  assert.equal(result?.toString(), "https://exgarasi.id/");
});

test("accepts the actual Worker hostname for controlled deployment smoke tests", () => {
  const result = resolveSellerInvitationBaseUrl("https://exgarasi.exgarasi-id.workers.dev/api/admin/seller-invitations");
  assert.equal(result?.origin, "https://exgarasi.exgarasi-id.workers.dev");
});

test("rejects untrusted hosts, credentials, insecure transport and malformed URLs", () => {
  assert.equal(resolveSellerInvitationBaseUrl("https://attacker.example/api"), null);
  assert.equal(resolveSellerInvitationBaseUrl("https://user:pass@exgarasi.id/api"), null);
  assert.equal(resolveSellerInvitationBaseUrl("http://exgarasi.id/api"), null);
  assert.equal(resolveSellerInvitationBaseUrl("not a URL"), null);
});

test("allows localhost only over HTTP for local development", () => {
  assert.equal(resolveSellerInvitationBaseUrl("http://localhost:3000/api")?.origin, "http://localhost:3000");
});
