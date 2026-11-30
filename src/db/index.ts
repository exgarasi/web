import { getCloudflareContext } from "@opennextjs/cloudflare";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { authSchemaTables } from "./auth-schema";
import { createDatabaseRuntimeCache } from "@/lib/database-runtime-cache";

type RuntimeEnv = {
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
};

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

    // This is an isolate-scoped shared pool. Do not end it after an individual
    // request: other concurrent requests may be using the same client. The
    // pool is released when the Worker isolate is retired.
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

// One client pool per Worker isolate and Hyperdrive connection string. The
// cache shares concurrent initialization and clears rejected initializations.
const getCachedDatabase = createDatabaseRuntimeCache(createDatabase);

export async function getDatabase() {
  const { env } = getCloudflareContext();
  const runtimeEnv = env as unknown as RuntimeEnv;
  const connectionString = runtimeEnv.HYPERDRIVE?.connectionString ?? runtimeEnv.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Cloudflare HYPERDRIVE binding is missing. Configure it in wrangler.jsonc.");
  }

  return getCachedDatabase(connectionString);
}
