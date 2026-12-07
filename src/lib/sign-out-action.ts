export async function completeSignOut(signOut: () => Promise<{ error?: unknown }>): Promise<boolean> {
  try {
    const result = await signOut();
    return !result.error;
  } catch {
    return false;
  }
}
