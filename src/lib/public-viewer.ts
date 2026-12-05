/**
 * Public storefront routes may render while the auth/session service is
 * temporarily unavailable. Protected routes must continue using the strict
 * current-user resolver directly.
 */
export async function getPublicViewer<User>(resolveCurrentUser: () => Promise<User | null>): Promise<User | null> {
  try {
    return await resolveCurrentUser();
  } catch {
    return null;
  }
}
