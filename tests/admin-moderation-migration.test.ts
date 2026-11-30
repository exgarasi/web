import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../database/0037_admin_listing_moderation.sql", import.meta.url),
  "utf8",
);

test("listing moderation database authorization matches catalog.moderate RBAC", () => {
  assert.match(migration, /ur\.role in \('admin', 'super_admin', 'moderator'\)/i);
  assert.doesNotMatch(migration, /if not public\.app_is_admin\(\)/i);
});

test("listing moderation rejects a null or unsupported decision", () => {
  assert.match(
    migration,
    /requested_decision is null\s+or requested_decision not in \('approved', 'rejected'\)/i,
  );
});
