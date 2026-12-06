import { readBoundedJsonBody } from "@/lib/bounded-json";

export const ADMIN_CATEGORY_BODY_LIMIT = 16 * 1024;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type CategoryCreateInput = {
  name: string;
  slug: string;
  parentId: string | null;
  sortOrder: number;
};

export type CategoryUpdateInput = CategoryCreateInput & {
  id: string;
  isActive: boolean;
};

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export type ReadJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: string };

export function toCategorySlug(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCommon(value: unknown): ParseResult<CategoryCreateInput> {
  if (!isRecord(value)) return { ok: false, error: "Data kategori tidak valid." };

  const name = typeof value.name === "string" ? value.name.trim() : "";
  const rawSlug = typeof value.slug === "string" ? value.slug.trim() : "";
  const slug = toCategorySlug(rawSlug || name);
  const parentId = value.parentId === null || value.parentId === ""
    ? null
    : typeof value.parentId === "string" ? value.parentId : "invalid";
  const sortOrder = value.sortOrder === undefined ? 0 : value.sortOrder;

  if (name.length < 2 || name.length > 80 || !slugPattern.test(slug)
    || (parentId !== null && (parentId === "invalid" || !uuidPattern.test(parentId)))
    || typeof sortOrder !== "number" || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    return { ok: false, error: "Nama, slug, induk, atau urutan kategori tidak valid." };
  }
  if (parentId === null && !slug.startsWith("catalog-")) {
    return { ok: false, error: "Slug kategori utama harus diawali catalog-." };
  }
  if (parentId !== null && slug.startsWith("catalog-")) {
    return { ok: false, error: "Awalan catalog- hanya untuk kategori utama." };
  }

  return { ok: true, value: { name, slug, parentId, sortOrder } };
}

export function parseCategoryCreateInput(value: unknown): ParseResult<CategoryCreateInput> {
  return parseCommon(value);
}

export function parseCategoryUpdateInput(value: unknown): ParseResult<CategoryUpdateInput> {
  if (!isRecord(value) || typeof value.id !== "string" || !uuidPattern.test(value.id)
    || typeof value.isActive !== "boolean") {
    return { ok: false, error: "ID atau status kategori tidak valid." };
  }
  const common = parseCommon(value);
  if (!common.ok) return common;
  if (common.value.parentId === value.id) return { ok: false, error: "Kategori tidak dapat menjadi induknya sendiri." };
  return { ok: true, value: { ...common.value, id: value.id, isActive: value.isActive } };
}

export async function readBoundedJson(request: Request, limit = ADMIN_CATEGORY_BODY_LIMIT): Promise<ReadJsonResult> {
  const result = await readBoundedJsonBody(request, limit);
  if (result.ok) return result;
  return result.status === 413
    ? { ...result, error: "Permintaan terlalu besar." }
    : { ...result, error: "Data kategori tidak valid." };
}
