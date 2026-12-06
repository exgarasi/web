export function canReadAdminOrderDetails(roles: readonly string[]): boolean {
  return roles.includes("admin") || roles.includes("super_admin");
}
