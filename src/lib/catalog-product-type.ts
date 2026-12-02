export type CatalogProductType = "diecast" | "parts" | "accessory" | "lifestyle" | "other";

const PRODUCT_TYPE_BY_ROOT: Readonly<Record<string, CatalogProductType>> = {
  "catalog-diecast": "diecast",
  "catalog-spare-parts": "parts",
  "catalog-aksesori-otomotif": "accessory",
  "catalog-apparel-lifestyle": "lifestyle",
};

export function getCatalogProductType(rootSlug: string): CatalogProductType {
  return PRODUCT_TYPE_BY_ROOT[rootSlug] ?? "other";
}
