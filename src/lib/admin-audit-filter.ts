export type AdminAuditSearchParams = {
  domain?: string | string[];
  resourceId?: string | string[];
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export function parseAdminAuditFilters(params: AdminAuditSearchParams) {
  const requestedResourceId = first(params.resourceId);
  const resourceId = requestedResourceId && uuid.test(requestedResourceId) ? requestedResourceId : null;
  const domain = first(params.domain) === "catalog" ? "catalog" : "all";
  return {
    resourceId,
    domain,
    requestedResourceId,
    invalidResourceId: Boolean(requestedResourceId && !resourceId),
  } as const;
}
