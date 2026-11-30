import assert from "node:assert/strict";
import test from "node:test";

// Contract tests for the database trigger migration. The SQL integration
// counterpart exercises the real trigger inside a rolled-back transaction.
const migrationContract = [
  "IF NEW.email_verified IS NOT TRUE THEN",
  "ON CONFLICT (email) DO NOTHING",
  "WHERE public.users.auth_user_id IS NULL",
  "OR public.users.auth_user_id = EXCLUDED.auth_user_id",
  "MESSAGE = 'AUTH_PROFILE_EMAIL_CONFLICT'",
  "INSERT INTO public.user_roles",
];

test("identity sync migration guards verification and prevents identity takeover", async () => {
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../database/0039_auth_identity_sync_hardening.sql", import.meta.url), "utf8");
  for (const fragment of migrationContract) assert.ok(sql.includes(fragment), `Missing migration guard: ${fragment}`);
});

test("identity sync regression SQL uses rollback and covers key conflict scenarios", async () => {
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../database/tests/auth_identity_sync_regression.sql", import.meta.url), "utf8");
  for (const fragment of [
    "BEGIN;",
    "ROLLBACK;",
    "UNVERIFIED_REGISTRATION_LINKED_PROFILE",
    "VERIFICATION_DID_NOT_LINK_AUTH_IDENTITY",
    "UNVERIFIED_DUPLICATE_OVERWROTE_EXISTING_PROFILE",
    "IDENTITY_TAKEOVER_WAS_NOT_REJECTED",
    "SAME_IDENTITY_UPDATE_BROKE_EXISTING_LINK",
  ]) assert.ok(sql.includes(fragment), `Missing SQL regression scenario: ${fragment}`);
});
