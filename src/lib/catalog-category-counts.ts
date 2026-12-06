export type CatalogCategory = { id: string; parentId: string | null; slug: string };
export type CategoryListingCount = { categoryId: string; count: number };

export function aggregateCategoryListingCounts(categories: CatalogCategory[], listingCounts: CategoryListingCount[]) {
  const rootIds = new Set(categories.filter(category => !category.parentId).map(category => category.id));
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const counts: Record<string, number> = Object.fromEntries(categories.map(category => [category.id, 0]));
  const rootTotals: Record<string, number> = Object.fromEntries([...rootIds].map(id => [id, 0]));

  for (const { categoryId, count } of listingCounts) {
    const category = categoryById.get(categoryId);
    if (!category || !Number.isFinite(count) || count <= 0) continue;

    counts[categoryId] += count;
    const rootId = category.parentId ?? category.id;
    if (rootIds.has(rootId)) rootTotals[rootId] += count;
  }

  // Child badges show their direct count, while root badges roll up the root and children.
  return { ...counts, ...rootTotals };
}
