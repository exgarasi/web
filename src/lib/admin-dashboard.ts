import { roleHasPermission, type AdminPermission } from "@/lib/admin-role-permissions";

type DashboardNavigationItem = { permission: AdminPermission };

export function dashboardNavigationForRoles<T extends DashboardNavigationItem>(items: readonly T[], roles: readonly string[]): T[] {
  return items.filter((item) => roles.some((role) => roleHasPermission(role, item.permission)));
}

export function orderBarHeight(count: number, maximum: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(maximum) || count <= 0 || maximum <= 0) return 0;
  return Math.min(100, Math.max(8, Math.round((count / maximum) * 100)));
}

