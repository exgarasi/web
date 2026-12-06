const legacyCategoryAliases = new Map([["catalog-diecast", "diecast"]]);

export type CatalogBrowserCategory = {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  children: { id: string; name: string; slug: string }[];
};

export function normalizeCatalogCategorySlug(value: string): string {
  const slug = value.trim().toLowerCase().slice(0, 80);
  return legacyCategoryAliases.get(slug) ?? slug;
}

export function resolveActiveCatalogRootSlug(
  categories: CatalogBrowserCategory[],
  rawCategory: string,
  normalizedCategory: string,
): string {
  if (!rawCategory && !normalizedCategory) return "";

  const exactRoot = categories.find(category => category.slug === rawCategory);
  if (exactRoot) return exactRoot.slug;

  const exactChildRoot = categories.find(category => category.children.some(child => child.slug === rawCategory));
  if (exactChildRoot) return exactChildRoot.slug;

  return categories.find(category => normalizeCatalogCategorySlug(category.slug) === normalizedCategory)?.slug
    ?? categories.find(category => category.children.some(child => child.slug === normalizedCategory))?.slug
    ?? categories[0]?.slug
    ?? "";
}

export function addLegacyDiecastRoot(
  categories: CatalogBrowserCategory[],
  listingCounts: Record<string, number>,
): { categories: CatalogBrowserCategory[]; listingCounts: Record<string, number> } {
  const hobbyRootIndex = categories.findIndex(category => category.slug === "hobi-collectible");
  const diecastChild = categories[hobbyRootIndex]?.children.find(child => child.slug === "diecast");
  if (hobbyRootIndex < 0 || !diecastChild) return { categories, listingCounts };

  const existingLegacyRoot = categories.find(category => category.slug === "catalog-diecast");
  if (existingLegacyRoot) {
    return {
      categories,
      listingCounts: {
        ...listingCounts,
        [existingLegacyRoot.id]: listingCounts[diecastChild.id] ?? 0,
      },
    };
  }

  const legacyRootId = "legacy-root:catalog-diecast";
  const legacyRoot: CatalogBrowserCategory = {
    id: legacyRootId,
    parentId: null,
    name: "Diecast",
    slug: "catalog-diecast",
    children: [],
  };
  const nextCategories = [...categories];
  nextCategories.splice(hobbyRootIndex + 1, 0, legacyRoot);

  return {
    categories: nextCategories,
    listingCounts: { ...listingCounts, [legacyRootId]: listingCounts[diecastChild.id] ?? 0 },
  };
}

