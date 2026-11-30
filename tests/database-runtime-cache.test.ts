import assert from "node:assert/strict";
import test from "node:test";
import { createDatabaseRuntimeCache } from "../src/lib/database-runtime-cache";

test("reuses one initialized pool for concurrent requests with the same Hyperdrive URL", async () => {
  let creates = 0;
  let release!: (value: { id: number }) => void;
  const getRuntime = createDatabaseRuntimeCache(async () => {
    creates += 1;
    return new Promise<{ id: number }>((resolve) => { release = resolve; });
  });

  const first = getRuntime("postgres://hyperdrive");
  const second = getRuntime("postgres://hyperdrive");
  assert.equal(creates, 1);
  release({ id: 1 });
  assert.deepEqual(await Promise.all([first, second]), [{ id: 1 }, { id: 1 }]);
});

test("reinitializes after a failed pool initialization", async () => {
  let creates = 0;
  const getRuntime = createDatabaseRuntimeCache(async () => {
    creates += 1;
    if (creates === 1) throw new Error("HYPERDRIVE_UNAVAILABLE");
    return { ready: true };
  });

  await assert.rejects(getRuntime("postgres://hyperdrive"), /HYPERDRIVE_UNAVAILABLE/);
  assert.deepEqual(await getRuntime("postgres://hyperdrive"), { ready: true });
  assert.equal(creates, 2);
});

test("uses a new pool when the Hyperdrive connection string changes", async () => {
  const opened: string[] = [];
  const getRuntime = createDatabaseRuntimeCache(async (connectionString) => {
    opened.push(connectionString);
    return { connectionString };
  });
  await getRuntime("postgres://one");
  await getRuntime("postgres://one");
  await getRuntime("postgres://two");
  assert.deepEqual(opened, ["postgres://one", "postgres://two"]);
});
