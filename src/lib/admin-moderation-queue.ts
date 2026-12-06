export type ModerationQueueFilter = "all" | "pending" | "approved" | "rejected" | "other";

export type ModerationQueueItem = {
  title: string;
  sku: string;
  storeName: string;
  status: string;
  moderationStatus: string;
};

export function matchesModerationFilter(item: ModerationQueueItem, filter: ModerationQueueFilter): boolean {
  if (filter === "all") return true;
  if (filter === "pending") return ["pending", "pending_review"].includes(item.moderationStatus)
    && ["draft", "pending_review"].includes(item.status);
  if (filter === "approved" || filter === "rejected") return item.moderationStatus === filter;
  return !["pending", "pending_review", "approved", "rejected"].includes(item.moderationStatus);
}

export function filterModerationQueue<T extends ModerationQueueItem>(
  items: readonly T[],
  filter: ModerationQueueFilter,
  query: string,
): T[] {
  const normalized = query.trim().toLocaleLowerCase();
  return items.filter((item) => matchesModerationFilter(item, filter)
    && (!normalized || [item.title, item.sku, item.storeName].some((value) => value.toLocaleLowerCase().includes(normalized))));
}
