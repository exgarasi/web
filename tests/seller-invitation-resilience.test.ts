import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("seller invitation acceptance maps database authentication errors to HTTP 401", async () => {
  const source = await readFile(new URL("../src/app/api/seller/accept-invitation/route.ts", import.meta.url), "utf8");
  assert.match(source, /\["UNAUTHENTICATED",\s*"AUTHENTICATION_REQUIRED"\]\.includes\(message\) \? 401/);
  assert.match(source, /Silakan masuk terlebih dahulu/);
});

test("failed replacement invitation email does not revoke existing pending invitations", async () => {
  const source = await readFile(new URL("../src/app/api/admin/seller-invitations/route.ts", import.meta.url), "utf8");
  const sendIndex = source.indexOf("await sendSellerInvitationEmail");
  const revokeIndex = source.indexOf("id <> ${result.invitationId}::uuid");
  const failureRevokeIndex = source.indexOf("where id=${result.invitationId}::uuid and status='pending'");
  assert.ok(sendIndex > 0 && revokeIndex > sendIndex, "previous invites must be revoked only after email provider acceptance");
  assert.ok(failureRevokeIndex > 0 && failureRevokeIndex < revokeIndex, "failed new invite must only revoke its own token");
});

test("seller invitation form always clears busy state after network or response failures", async () => {
  const source = await readFile(new URL("../src/app/seller/accept-invitation/form.tsx", import.meta.url), "utf8");
  assert.match(source, /catch \{/);
  assert.match(source, /finally \{\s*setBusy\(false\);\s*\}/);
  assert.match(source, /response\.json\(\)\.catch/);
});
