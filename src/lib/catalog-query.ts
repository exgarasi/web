import { normalizeCatalogCategorySlug } from "@/lib/catalog-category";

export const catalogPageSize = 48;

export type CatalogFilters = {
  q: string;
  category: string;
  type: string;
  condition: string;
  availability: string;
  currency: string;
  sort: string;
};

export type CatalogQueryParams = CatalogFilters & { page: number };
export type CatalogSearchParams = Record<string, string | string[] | undefined>;

const productTypes = ["cars", "motorcycles", "bicycles", "scooters", "diecast", "parts", "accessory", "lifestyle", "other"];
const conditions = ["new", "used", "refurbished"];
const availabilities = ["in_stock", "out_of_stock"];
const currencies = ["IDR", "USD"];
const sorts = ["price_low_high", "price_high_low"];
const maxCatalogPage = 10_000;

export function isVehicleProductType(productType: string): boolean {
  return ["cars", "motorcycles", "bicycles", "scooters"].includes(productType);
}

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function safeChoice(value: string | string[] | undefined, choices: string[]): string {
  const candidate = firstValue(value);
  return choices.includes(candidate) ? candidate : "";
}

export function parseCatalogQuery(params: CatalogSearchParams): CatalogQueryParams {
  const currency = safeChoice(params.currency, currencies);
  const requestedSort = safeChoice(params.sort, sorts);
  const requestedPage = Number(firstValue(params.page));
  const search = firstValue(params.q);
  const category = normalizeCatalogCategorySlug(firstValue(params.category));

  return {
    q: search.trim().slice(0, 80),
    category,
    type: safeChoice(params.type, productTypes),
    condition: safeChoice(params.condition, conditions),
    availability: safeChoice(params.availability, availabilities) || "all",
    currency,
    sort: requestedSort && !currency ? "newest" : requestedSort || "newest",
    page: Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= maxCatalogPage ? requestedPage : 1,
  };
}

export function buildCatalogHref(
  filters: CatalogFilters,
  options: { category?: string; page?: number } = {},
): string {
  const params = new URLSearchParams();
  const values = {
    q: filters.q,
    category: options.category ?? filters.category,
    type: filters.type,
    condition: filters.condition,
    availability: filters.availability === "all" ? "" : filters.availability,
    currency: filters.currency,
    sort: filters.sort === "newest" ? "" : filters.sort,
  };

  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  if (options.page && options.page > 1) params.set("page", String(options.page));

  const query = params.toString();
  return query ? `/catalog?${query}` : "/catalog";
}
