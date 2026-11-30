import { cache } from "react";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { UnauthenticatedError } from "@/lib/auth-errors";

const getRequestAuthContext = cache(async () => {
  const authRuntime = await getAuth();
  let session;
  try {
    session = await authRuntime.auth.api.getSession({ headers: await headers() });
  } catch (error) {
    await authRuntime.close();
    throw error;
  }

  if (!session) {
    await authRuntime.close();
    throw new UnauthenticatedError();
  }

  const database = authRuntime.database;
  try {
    const profiles = await database.sql`select public.app_profile_id_for_auth_user(${session.user.id}) as id`;
    const appUserId = profiles[0]?.id as string | undefined;
    if (!appUserId) throw new Error("APPLICATION_PROFILE_NOT_FOUND");
    return { database, appUserId };
  } catch (error) {
    await authRuntime.close();
    throw error;
  }
});

export async function withAuthenticatedDb<T>(
  callback: (tx: Awaited<ReturnType<typeof getRequestAuthContext>>["database"]["sql"], appUserId: string) => Promise<T>,
): Promise<T> {
  const { database, appUserId } = await getRequestAuthContext();
  return database.sql.begin(async (tx) => {
    await tx`select set_config('app.user_id', ${appUserId}, true)`;
    return callback(tx as unknown as typeof database.sql, appUserId);
  }) as Promise<T>;
}
