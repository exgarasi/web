export type CatalogCategory = { id: string; parentId: string | null };
export type CategoryListingCount = { categoryId: string; count: number };

export function aggregateCategoryListingCounts(categories: CatalogCategory[], listingCounts: CategoryListingCount[]) {
  const rootIds = new Set(categories.filter(category => !category.parentId).map(category => category.id));
  const rootByCategory = new Map(categories.map(category => [category.id, category.parentId ?? category.id]));
  const totals: Record<string, number> = Object.fromEntries([...rootIds].map(id => [id, 0]));

  for (const { categoryId, count } of listingCounts) {
    const rootId = rootByCategory.get(categoryId);
    if (rootId && rootIds.has(rootId) && Number.isFinite(count) && count > 0) {
      totals[rootId] += count;
    }
  }

  return totals;
}
