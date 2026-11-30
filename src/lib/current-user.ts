import { withAuthenticatedDb } from "@/lib/db-context";
import { isUnauthenticatedError } from "@/lib/auth-errors";

type AuthenticatedDb = typeof withAuthenticatedDb;

export function createCurrentUserResolver(withDb: AuthenticatedDb) {
  return async function getCurrentUser() {
    try {
      return await withDb(async (tx) => {
        const rows = await tx`
          select u.id, u.email, u.full_name, u.status,
            coalesce(array_agg(distinct ur.role) filter (where ur.role is not null), '{}') as roles
          from public.users u left join public.user_roles ur on ur.user_id = u.id
          where u.id = public.app_current_user_id()
          group by u.id limit 1
        `;
        return rows[0] ?? null;
      });
    } catch (error) {
      if (isUnauthenticatedError(error)) return null;
      console.error("[auth/current-user] profile resolution failed", {
        name: error instanceof Error ? error.name : "UnknownError",
        code: error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code).slice(0, 64)
          : undefined,
      });
      throw error;
    }
  };
}

export const getCurrentUser = createCurrentUserResolver(withAuthenticatedDb);
