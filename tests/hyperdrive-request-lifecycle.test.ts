import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const database = readFileSync(new URL("../src/db/index.ts", import.meta.url), "utf8");
const context = readFileSync(new URL("../src/lib/db-context.ts", import.meta.url), "utf8");
const authRoute = readFileSync(new URL("../src/app/api/auth/[...all]/route.ts", import.meta.url), "utf8");

test("Hyperdrive client is created per request instead of cached in Worker isolate scope", () => {
  assert.match(database, /return createDatabase\(connectionString\)/);
  assert.doesNotMatch(database, /createDatabaseRuntimeCache/);
  assert.match(database, /scoped to this request/);
  assert.match(database, /max: 1/);
  assert.match(database, /close: async \(\) => \{ await client\.end\(\{ timeout: 1 \}\); \}/);
});

test("authenticated database context closes its request-scoped client after transaction", () => {
  assert.match(context, /finally\s*\{[\s\S]*await database\.close\(\)/);
});

test("Better Auth API route always closes its request-scoped database client", () => {
  assert.match(authRoute, /finally\s*\{[\s\S]*await authRuntime\.close\(\)/);
});
