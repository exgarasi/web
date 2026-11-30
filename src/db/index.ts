import { getCloudflareContext } from "@opennextjs/cloudflare";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { authSchemaTables } from "./auth-schema";

type RuntimeEnv = {
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
};

export async function getDatabase() {
  const { env } = getCloudflareContext();
  const runtimeEnv = env as unknown as RuntimeEnv;
  const connectionString = runtimeEnv.HYPERDRIVE?.connectionString ?? runtimeEnv.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Cloudflare HYPERDRIVE binding is missing. Configure it in wrangler.jsonc.");
  }

  const startedAt = Date.now();
  let stage = "client_init";

  // Hyperdrive manages the origin connection pool. Use a normal Postgres.js
  // client: reserve() pins a connection and SET ROLE is not safe to rely on
  // across Hyperdrive's transaction-pooled requests. Hyperdrive's origin
  // credentials must already be the least-privilege exgarasi_app role.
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
      // Do not call client.end() per Worker request: Hyperdrive owns and
      // reuses the underlying origin pool across requests.
      close: async () => undefined,
    };
  } catch (error) {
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
