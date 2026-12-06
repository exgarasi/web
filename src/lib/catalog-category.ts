const legacyCategoryAliases = new Map([["catalog-diecast", "diecast"]]);

export function normalizeCatalogCategorySlug(value: string): string {
  const slug = value.trim().toLowerCase().slice(0, 80);
  return legacyCategoryAliases.get(slug) ?? slug;
}
