import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { UnauthenticatedError } from "@/lib/auth-errors";
import { resolveAuthenticatedContext } from "@/lib/auth-session";

async function getRequestAuthContext() {
  const authRuntime = await getAuth();
  try {
    const { appUserId } = await resolveAuthenticatedContext({
      getSession: async () => authRuntime.auth.api.getSession({ headers: await headers() }),
      resolveAppUserId: async (session) => {
        const profiles = await authRuntime.database.sql`
          select app_user_id, is_active
          from public.app_auth_profile_status_for_auth_user(${session.user.id})
        `;
        const profile = profiles[0];
        if (!profile) return undefined;
        if (!profile.is_active) throw new UnauthenticatedError();
        return profile.app_user_id as string;
      },
    });
    return { database: authRuntime.database, appUserId };
  } catch (error) {
    // Release the request-scoped client when session or profile lookup fails.
    await authRuntime.close().catch(() => undefined);
    throw error;
  }
}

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
    await database.close().catch(() => undefined);
  }
}
