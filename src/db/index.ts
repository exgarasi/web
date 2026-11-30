import { getCloudflareContext } from "@opennextjs/cloudflare";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { authSchemaTables } from "./auth-schema";

type RuntimeEnv = {
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
};

type DatabaseRuntime = {
  connectionString: string;
  promise: Promise<{
    sql: ReturnType<typeof postgres>;
    db: ReturnType<typeof drizzle>;
    close: () => Promise<void>;
  }>;
};

// Reuse one Postgres.js client per Worker isolate. Hyperdrive pools origin
// connections, but constructing a new local client for every request while
// never ending it leaks local pools and defeats connection reuse.
let databaseRuntime: DatabaseRuntime | undefined;

async function createDatabase(connectionString: string) {
  const startedAt = Date.now();
  let stage = "client_init";
  const client = postgres(connectionString, {
    max: 5,
    fetch_types: false,
    prepare: true,
    connect_timeout: 10,
    connection: { application_name: "EXGARASI Cloudflare Worker" },
  });

  try {
    stage = "verify_runtime_role";
    const [identity] = await client`select current_user as role`;
    if (identity?.role !== "exgarasi_app") {
      throw new Error("DATABASE_RUNTIME_ROLE_MISMATCH");
    }
    console.info("[db] connected", {
      role: identity.role,
      elapsedMs: Date.now() - startedAt,
    });

    return {
      sql: client,
      db: drizzle(client, { schema: authSchemaTables }),
      close: async () => undefined,
    };
  } catch (error) {
    await client.end({ timeout: 1 }).catch(() => undefined);
    console.error("[db] connection failed", {
      stage,
      elapsedMs: Date.now() - startedAt,
      name: error instanceof Error ? error.name : "UnknownError",
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code)
          : undefined,
    });
    throw error;
  }
}

export async function getDatabase() {
  const { env } = getCloudflareContext();
  const runtimeEnv = env as unknown as RuntimeEnv;
  const connectionString = runtimeEnv.HYPERDRIVE?.connectionString ?? runtimeEnv.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Cloudflare HYPERDRIVE binding is missing. Configure it in wrangler.jsonc.");
  }

  if (!databaseRuntime || databaseRuntime.connectionString !== connectionString) {
    const promise = createDatabase(connectionString);
    databaseRuntime = { connectionString, promise };
    void promise.catch(() => {
      if (databaseRuntime?.promise === promise) databaseRuntime = undefined;
    });
  }

  return databaseRuntime.promise;
}
