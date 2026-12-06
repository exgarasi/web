import { roleHasPermission, type AdminPermission } from "@/lib/admin-role-permissions";

type DashboardNavigationItem = { permission: AdminPermission };

export function dashboardNavigationForRoles<T extends DashboardNavigationItem>(items: readonly T[], roles: readonly string[]): T[] {
  return items.filter((item) => roles.some((role) => roleHasPermission(role, item.permission)));
}

export function orderBarHeight(count: number, maximum: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(maximum) || count <= 0 || maximum <= 0) return 0;
  return Math.min(100, Math.max(8, Math.round((count / maximum) * 100)));
}

export const ADMIN_ORDER_STATUSES = [
  "pending_payment", "paid", "processing", "partially_shipped", "shipped",
  "completed", "cancelled", "refunded", "partially_refunded",
] as const;

export type AdminOrderStatus = typeof ADMIN_ORDER_STATUSES[number];

export function parseAdminOrderFilters(query: { q?: string | string[]; status?: string | string[] }): { search: string; status: AdminOrderStatus | "" } {
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const status = typeof query.status === "string" && ADMIN_ORDER_STATUSES.includes(query.status as AdminOrderStatus)
    ? query.status as AdminOrderStatus
    : "";
  return { search, status };
}

export const ADMIN_STORE_STATUSES = ["invited", "pending_review", "active", "suspended", "closed"] as const;

export type AdminStoreStatus = typeof ADMIN_STORE_STATUSES[number];

export function parseAdminSellerFilters(query: { q?: string | string[]; status?: string | string[] }): { search: string; status: AdminStoreStatus | "" } {
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const status = typeof query.status === "string" && ADMIN_STORE_STATUSES.includes(query.status as AdminStoreStatus)
    ? query.status as AdminStoreStatus
    : "";
  return { search, status };
}

export const ADMIN_CUSTOMER_STATUSES = ["active", "suspended", "pending"] as const;

export type AdminCustomerStatus = typeof ADMIN_CUSTOMER_STATUSES[number];

export function parseAdminCustomerFilters(query: { q?: string | string[]; status?: string | string[] }): { search: string; status: AdminCustomerStatus | "" } {
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const status = typeof query.status === "string" && ADMIN_CUSTOMER_STATUSES.includes(query.status as AdminCustomerStatus)
    ? query.status as AdminCustomerStatus
    : "";
  return { search, status };
}

