import { cache } from "react";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { resolveAuthenticatedContext } from "@/lib/auth-session";

const getRequestAuthContext = cache(async () => {
  const authRuntime = await getAuth();
  try {
    const { appUserId } = await resolveAuthenticatedContext({
      getSession: async () => authRuntime.auth.api.getSession({ headers: await headers() }),
      resolveAppUserId: async (session) => {
        const profiles = await authRuntime.database.sql`select public.app_profile_id_for_auth_user(${session.user.id}) as id`;
        return profiles[0]?.id as string | undefined;
      },
    });
    return { database: authRuntime.database, appUserId };
  } catch (error) {
    // The database runtime is a shared isolate pool; close() is intentionally
    // a no-op for a healthy shared pool. Keep the hook for failed runtimes and
    // future adapters that own request-scoped resources.
    await authRuntime.close();
    throw error;
  }
});

export async function withAuthenticatedDb<T>(
  callback: (tx: Awaited<ReturnType<typeof getRequestAuthContext>>["database"]["sql"], appUserId: string) => Promise<T>,
): Promise<T> {
  const { database, appUserId } = await getRequestAuthContext();
  try {
    return await database.sql.begin(async (tx) => {
      await tx`select set_config('app.user_id', ${appUserId}, true)`;
      return callback(tx as unknown as typeof database.sql, appUserId);
    }) as T;
  } finally {
    // The client is request-scoped; Hyperdrive retains its own backend pool.
    await database.close();
  }
}
