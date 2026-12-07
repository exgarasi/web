export type ModerationQueueFilter = "all" | "pending" | "approved" | "rejected" | "other";

export type ModerationQueueItem = {
  title: string;
  sku: string;
  storeName: string;
  status: string;
  moderationStatus: string;
};

export type ListingApprovalData = {
  title: string;
  sku: string;
  storeStatus: string;
  price: string | number;
  currency: string;
  condition: string;
  stock: number;
  categoryId: string | null;
  categoryStatus: "active" | "inactive" | "non_buyer" | "unknown";
  imageKey: string | null;
};

export const ADMIN_BULK_APPROVAL_LIMIT = 25;

const MAX_PRICE_AMOUNT = BigInt("9223372036854775807");

export function hasAtomicListingApprovalRole(roles: readonly string[]): boolean {
  return roles.includes("admin") || roles.includes("super_admin") || roles.includes("moderator");
}

export function getListingApprovalIssues(item: ListingApprovalData): string[] {
  const issues: string[] = [];
  const title = item.title.trim();
  const sku = item.sku.trim();
  const price = typeof item.price === "number" ? String(item.price) : item.price.trim();
  const positiveIntegerPrice = /^[1-9][0-9]{0,18}$/.test(price);

  if (title.length < 1 || title.length > 180) issues.push("Judul listing wajib diisi (maksimal 180 karakter).");
  if (item.storeStatus !== "active") issues.push("Toko seller harus aktif sebelum listing disetujui.");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(sku)) issues.push("SKU listing belum valid.");
  if (!positiveIntegerPrice || BigInt(price) > MAX_PRICE_AMOUNT) {
    issues.push("Harga harus bilangan bulat positif yang muat dalam nilai transaksi.");
  }
  if (!["IDR", "USD"].includes(item.currency)) issues.push("Mata uang harus IDR atau USD.");
  if (!["new", "used", "refurbished"].includes(item.condition)) issues.push("Kondisi listing belum valid.");
  if (!Number.isInteger(item.stock) || item.stock < 0 || item.stock > 100000) issues.push("Stok listing belum valid.");
  if (!item.categoryId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.categoryId)) {
    issues.push("Kategori belum tersedia untuk diverifikasi dari antrean moderasi.");
  } else if (item.categoryStatus === "inactive") {
    issues.push("Kategori listing harus aktif.");
  } else if (item.categoryStatus === "non_buyer") {
    issues.push("Kategori tidak tampil pada navigasi katalog Buyer.");
  } else if (item.categoryStatus !== "active") {
    issues.push("Status kategori belum dapat diverifikasi oleh Admin.");
  }
  if (!item.imageKey?.trim()) issues.push("Tambahkan minimal satu foto sebelum listing disetujui.");

  return issues;
}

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
