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

  // Hyperdrive owns the origin connection pool. Keep this client request-scoped,
  // bound all connection/query waits, and do not close Hyperdrive's client pool
  // with sql.end() at the end of every Worker invocation.
  const client = postgres(connectionString, {
    max: 5,
    fetch_types: false,
    prepare: true,
    connect_timeout: 10,
    queue_timeout: 10,
    query_timeout: 10,
    connection: { application_name: "EXGARASI Cloudflare Worker" },
  });

  let reserved: Awaited<ReturnType<typeof client.reserve>> | undefined;

  try {
    stage = "reserve";
    console.info("[db] reserve.start");
    reserved = await client.reserve();
    console.info("[db] reserve.ok", { elapsedMs: Date.now() - startedAt });

    stage = "set_runtime_role";
    await reserved`SET ROLE exgarasi_app`;

    stage = "verify_runtime_role";
    const [identity] = await reserved`select current_user as role`;
    if (identity?.role !== "exgarasi_app") {
      throw new Error("DATABASE_RUNTIME_ROLE_MISMATCH");
    }
    console.info("[db] runtime_role.ok", { elapsedMs: Date.now() - startedAt });

    return {
      sql: reserved,
      db: drizzle(reserved, { schema: authSchemaTables }),
      close: async () => {
        try {
          // Reset session state before releasing the reserved connection so
          // another request cannot inherit the restricted role unexpectedly.
          await reserved!`RESET ROLE`;
        } finally {
          reserved!.release();
        }
      },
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
    reserved?.release();
    throw error;
  }
}
