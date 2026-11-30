import { UnauthenticatedError } from "@/lib/auth-errors";

export async function resolveAuthenticatedContext<TSession>(dependencies: {
  getSession: () => Promise<TSession | null | undefined>;
  resolveAppUserId: (session: TSession) => Promise<string | null | undefined>;
}) {
  const session = await dependencies.getSession();
  if (!session) throw new UnauthenticatedError();

  const appUserId = await dependencies.resolveAppUserId(session);
  if (!appUserId) throw new Error("APPLICATION_PROFILE_NOT_FOUND");

  return { session, appUserId };
}
