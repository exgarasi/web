import { getDatabase } from "@/db";
import { resolvePublicImageUrl } from "@/lib/image-url";
import type { CatalogProduct } from "@/app/catalog/catalog-grid";
import { HomeContent } from "./home-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ListingRow = {
  id: string;
  seller_sku: string;
  title: string;
  description: string | null;
  price_amount: string;
  currency: string;
  condition: string;
  product_type: string;
  category_name: string | null;
  brand_name: string | null;
  store_name: string;
  stock: number | null;
  image_url: string | null;
  attributes: Record<string, unknown> | null;
};

function toCatalogProduct(row: ListingRow): CatalogProduct {
  return {
    id: String(row.id),
    sku: String(row.seller_sku),
    title: String(row.title),
    description: row.description ? String(row.description) : null,
    priceAmount: Number(row.price_amount),
    currency: String(row.currency),
    condition: String(row.condition),
    productType: String(row.product_type),
    categoryName: row.category_name ? String(row.category_name) : null,
    brandName: row.brand_name ? String(row.brand_name) : null,
    storeName: String(row.store_name),
    stock: Number(row.stock ?? 0),
    imageUrl: resolvePublicImageUrl(row.image_url),
    attributes: row.attributes ?? {},
  };
}

export default async function HomePage() {
  let latestListings: CatalogProduct[] = [];
  let officialListings: CatalogProduct[] = [];
  let officialStoreAvailable = false;
  let catalogUnavailable = false;
  let db: Awaited<ReturnType<typeof getDatabase>> | null = null;

  try {
    db = await getDatabase();
    const [latestRows, officialRows, officialStoreRows] = await Promise.all([
      db.sql<ListingRow[]>`
        select l.id, l.seller_sku, coalesce(l.title_override, p.title) as title,
          coalesce(l.description_override, p.description) as description,
          l.price_amount::text as price_amount, l.currency, l.condition::text as condition,
          p.product_type, c.name as category_name, b.name as brand_name, s.name as store_name,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as stock,
          (select li.object_key from public.listing_images li
            where li.listing_id=l.id order by li.sort_order, li.created_at limit 1) as image_url,
          p.attributes || coalesce(l.attributes, '{}'::jsonb) as attributes
        from public.listings l
        join public.products p on p.id=l.product_id
        join public.stores s on s.id=l.store_id
        left join public.categories c on c.id=p.category_id
        left join public.brands b on b.id=p.brand_id
        left join public.inventories i on i.listing_id=l.id
        where l.status='active' and s.status='active' and p.moderation_status='approved'
        order by l.created_at desc, l.id asc limit 8
      `,
      db.sql<ListingRow[]>`
        select l.id, l.seller_sku, coalesce(l.title_override, p.title) as title,
          coalesce(l.description_override, p.description) as description,
          l.price_amount::text as price_amount, l.currency, l.condition::text as condition,
          p.product_type, c.name as category_name, b.name as brand_name, s.name as store_name,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as stock,
          (select li.object_key from public.listing_images li
            where li.listing_id=l.id order by li.sort_order, li.created_at limit 1) as image_url,
          p.attributes || coalesce(l.attributes, '{}'::jsonb) as attributes
        from public.listings l
        join public.products p on p.id=l.product_id
        join public.stores s on s.id=l.store_id
        left join public.categories c on c.id=p.category_id
        left join public.brands b on b.id=p.brand_id
        left join public.inventories i on i.listing_id=l.id
        where l.status='active' and s.status='active' and s.store_type='official'
          and s.slug='exgarasi-official' and p.moderation_status='approved'
        order by l.created_at desc, l.id asc limit 4
      `,
      db.sql`select 1 from public.stores
        where slug='exgarasi-official' and store_type='official' and status='active' limit 1`,
    ]);
    latestListings = latestRows.map((row) => toCatalogProduct(row));
    officialListings = officialRows.map((row) => toCatalogProduct(row));
    officialStoreAvailable = officialStoreRows.length > 0;
  } catch (error) {
    catalogUnavailable = true;
    console.error("EXGARASI homepage listing query failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      code: typeof error === "object" && error !== null && "code" in error
        ? String(error.code).slice(0, 40)
        : undefined,
    });
  } finally {
    await db?.close();
  }

  return <HomeContent
    latestListings={latestListings}
    officialListings={officialListings}
    officialStoreAvailable={officialStoreAvailable}
    catalogUnavailable={catalogUnavailable}
  />;
}
