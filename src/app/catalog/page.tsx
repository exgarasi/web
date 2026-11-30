import Link from "next/link";
import { ArrowLeft, Search, SlidersHorizontal } from "lucide-react";
import { CurrencySwitcher, LanguageSwitcher } from "@/components/locale-provider";
import { LocaleText } from "@/components/locale-text";
import { MarketplaceSearchInput } from "@/components/marketplace-search-input";
import { getDatabase } from "@/db";
import { CatalogGrid, type CatalogProduct } from "./catalog-grid";
import { getCurrentUser } from "@/lib/current-user";
import { AccountHeader } from "@/components/account-header";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { CategoryBrowser } from "./category-browser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ q?: string; category?: string }>;

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const search = (params.q ?? "").trim().slice(0, 80);
  const category = (params.category ?? "").trim().slice(0, 80);
  let products: CatalogProduct[] = [];
  let categories: { id: string; parentId: string | null; name: string; slug: string; children: { id: string; name: string; slug: string }[] }[] = [];
  let catalogUnavailable = false;
  let db: Awaited<ReturnType<typeof getDatabase>> | null = null;
  try {
    db = await getDatabase();
    const [rows, categoryRows] = await Promise.all([
      db.sql`
        select l.id, l.seller_sku, coalesce(l.title_override, p.title) as title,
          coalesce(l.description_override, p.description) as description,
          l.price_amount::text as price_amount, l.currency,
          l.condition::text as condition, l.attributes as listing_attributes, p.attributes as product_attributes,
          p.product_type, c.name as category_name, c.slug as category_slug,
          b.name as brand_name, s.name as store_name,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as stock,
          (select li.object_key from public.listing_images li where li.listing_id = l.id order by li.sort_order asc, li.created_at asc limit 1) as image_url
        from public.listings l
        join public.products p on p.id = l.product_id
        join public.stores s on s.id = l.store_id
        left join public.categories c on c.id = p.category_id
        left join public.brands b on b.id = p.brand_id
        left join public.inventories i on i.listing_id = l.id
        where l.status = 'active' and s.status = 'active'
          and p.moderation_status = 'approved'
          and (${search} = '' or coalesce(l.title_override, p.title) ilike ${'%' + search + '%'}
            or l.seller_sku ilike ${'%' + search + '%'}
            or coalesce(b.name, '') ilike ${'%' + search + '%'}
            or coalesce(p.attributes->>'make','') ilike ${'%' + search + '%'}
            or coalesce(p.attributes->>'model','') ilike ${'%' + search + '%'})
          and (
            ${category} = ''
            or c.slug = ${category}
            or c.parent_id = (select id from public.categories where slug = ${category} limit 1)
            or exists (
              select 1
              from public.category_legacy_mappings mapping
              join public.categories selected_root on selected_root.id = mapping.target_main_category_id
              where mapping.legacy_category_id = c.id and selected_root.slug = ${category}
            )
            or (
              ${category} = 'vehicles' and c.slug = any(array['sepeda','skuter']::text[])
            )
            or (
              ${category} in ('vehicles','merchandise-apparel','hobby-collectibles','accessories-parts')
              and exists (
                select 1 from public.categories selected_root
                where selected_root.id = coalesce(c.parent_id, c.id)
                  and selected_root.slug = any(
                    case ${category}
                      when 'vehicles' then array['mobil','motor','sepeda','skuter']::text[]
                      when 'merchandise-apparel' then array['catalog-apparel-lifestyle']::text[]
                      when 'hobby-collectibles' then array['catalog-diecast','catalog-rc-hobby']::text[]
                      when 'accessories-parts' then array['catalog-spare-parts','catalog-aksesori-otomotif','catalog-lainnya']::text[]
                      else array[]::text[]
                    end
                  )
              )
            )
            or (
              ${category} in ('merchandise-apparel','hobby-collectibles','accessories-parts')
              and exists (
                select 1
                from public.category_legacy_mappings mapping
                join public.categories selected_root on selected_root.id = mapping.target_main_category_id
                where mapping.legacy_category_id = c.id
                  and selected_root.slug = any(
                    case ${category}
                      when 'merchandise-apparel' then array['catalog-apparel-lifestyle']::text[]
                      when 'hobby-collectibles' then array['catalog-diecast','catalog-rc-hobby']::text[]
                      when 'accessories-parts' then array['catalog-spare-parts','catalog-aksesori-otomotif','catalog-lainnya']::text[]
                      else array[]::text[]
                    end
                  )
              )
            )
            or (
              ${category} = 'accessories-parts'
              and exists (
                select 1 from public.categories selected_root
                where selected_root.id = coalesce(c.parent_id, c.id)
                  and selected_root.slug like 'catalog-%'
                  and selected_root.slug <> all(array[
                    'catalog-apparel-lifestyle','catalog-diecast','catalog-rc-hobby'
                  ]::text[])
              )
            )
          )
        order by l.created_at desc
        limit 48
      `,
      db.sql`
        select c.id, c.parent_id, c.name, c.slug, mapping.target_main_category_id
        from public.categories c
        left join public.category_legacy_mappings mapping on mapping.legacy_category_id = c.id
        where c.is_active = true
        order by c.sort_order, c.name
      `,
    ]);
    products = rows.map((row) => ({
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
      imageUrl: resolvePublicImageUrl(row.image_url ? String(row.image_url) : null),
      attributes: { ...(row.product_attributes as Record<string, unknown> ?? {}), ...(row.listing_attributes as Record<string, unknown> ?? {}) },
    }));
    const categoryItems = categoryRows.map((row) => ({
      id: String(row.id),
      parentId: row.parent_id ? String(row.parent_id) : null,
      name: String(row.name),
      slug: String(row.slug),
      targetMainCategoryId: row.target_main_category_id ? String(row.target_main_category_id) : null,
    }));
    const rootGroups = [
      { id: "vehicles", parentId: null, name: "Kendaraan", slug: "vehicles", rootSlugs: ["mobil", "motor"], extraSlugs: ["sepeda", "skuter"] },
      { id: "merchandise-apparel", parentId: null, name: "Merchandise & Apparel", slug: "merchandise-apparel", rootSlugs: ["catalog-apparel-lifestyle"] },
      { id: "hobby-collectibles", parentId: null, name: "Hobby & Koleksi", slug: "hobby-collectibles", rootSlugs: ["catalog-diecast", "catalog-rc-hobby"] },
      { id: "accessories-parts", parentId: null, name: "Aksesori & Part", slug: "accessories-parts", rootSlugs: ["catalog-spare-parts", "catalog-aksesori-otomotif", "catalog-lainnya"] },
    ];
    const assignedRootSlugs = new Set(rootGroups.flatMap((group) => group.rootSlugs));
    const additionalRootSlugs = categoryItems
      .filter((item) => item.parentId === null && item.slug.startsWith("catalog-") && !assignedRootSlugs.has(item.slug))
      .map((item) => item.slug);
    categories = rootGroups.map((group) => {
      const groupMainSlugs = group.id === "accessories-parts"
        ? [...group.rootSlugs, ...additionalRootSlugs]
        : group.rootSlugs;
      const roots = categoryItems.filter((item) => groupMainSlugs.includes(item.slug));
      const rootItems = roots.map((root) => ({ id: root.id, name: root.name, slug: root.slug }));
      const groupRootIds = new Set(roots.map((root) => root.id));
      const children = categoryItems.filter((item) => {
        const isDirectChild = item.parentId !== null && groupRootIds.has(item.parentId);
        const isMappedLegacy = item.targetMainCategoryId !== null && groupRootIds.has(item.targetMainCategoryId);
        const duplicateRootLabel = roots.some((root) =>
          root.id === item.targetMainCategoryId && root.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        return (isDirectChild || isMappedLegacy)
          && !groupMainSlugs.includes(item.slug)
          && !duplicateRootLabel;
      });
      const legacyGroups = categoryItems
        .filter((item) => group.extraSlugs?.includes(item.slug))
        .map((item) => ({ id: item.id, name: item.name, slug: item.slug }));
      const visibleChildren = [...legacyGroups, ...children]
        .filter((item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index);
      return { id: group.id, parentId: null, name: group.name, slug: group.slug, children: [...rootItems, ...visibleChildren] };
    });
  } catch (error) {
    catalogUnavailable = true;
    console.error("EXGARASI catalog query failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      code: typeof error === "object" && error !== null && "code" in error ? String(error.code).slice(0, 40) : undefined,
    });
  } finally {
    await db?.close();
  }

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-[#111318]">
      {user ? (
        <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} />
      ) : (
      <header className="sticky top-0 z-30 border-b border-[#e9edf2] bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <Link href="/" className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-[13px] font-black tracking-[-.08em] text-white">EX</span><span className="text-[18px] font-black tracking-[.16em]">EXGARASI<span className="text-[#0099ff]">.</span></span></Link>
          <div className="flex items-center gap-2"><LanguageSwitcher/><Link href="/sign-in" className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-[#111318] px-5 py-2.5 text-[12px] font-bold leading-none !text-white transition hover:bg-[#0099ff]"><LocaleText id="Masuk" en="Sign in" /></Link></div>
        </div>
      </header>
      )}
      <section className="border-b border-[#e9edf2] bg-white">
        <div className="mx-auto max-w-[1440px] px-5 pb-9 pt-8 sm:px-8 sm:pb-12 lg:px-12">
          <Link href="/" className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#8993a1] transition hover:text-[#0099ff]"><ArrowLeft size={13}/> <LocaleText id="Beranda" en="Home" /></Link>
          <div className="mt-7 flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div><p className="text-[10px] font-bold tracking-[.25em] text-[#0099ff]">EXGARASI / MARKETPLACE</p><h1 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl"><LocaleText id="Temukan pilihanmu" en="Explore the marketplace" /><span className="text-[#0099ff]">.</span></h1><p className="mt-3 max-w-xl text-[13px] leading-6 text-[#7c8796]"><LocaleText id="Jelajahi Diecast, Spare Parts, Aksesori Otomotif, RC & Hobby, Apparel & Lifestyle, dan kategori lainnya dari EXGARASI Official serta partner pilihan." en="Explore Diecast, Spare Parts, Automotive Accessories, RC & Hobby, Apparel & Lifestyle, and more from EXGARASI Official and selected partners." /></p></div>
            <form action="/catalog" className="flex w-full max-w-[460px] items-center rounded-xl border border-[#dfe5eb] bg-[#f8fafc] p-1.5 focus-within:border-[#0099ff] focus-within:bg-white">
              <Search className="ml-3 shrink-0 text-[#9aa4b2]" size={17}/><MarketplaceSearchInput name="q" defaultValue={search} />{category?<input type="hidden" name="category" value={category}/>:null}<button className="rounded-lg bg-[#111318] px-4 py-3 text-[11px] font-bold text-white transition hover:bg-[#0099ff]"><LocaleText id="Cari" en="Search" /></button>
            </form>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-[#687384]"><SlidersHorizontal size={14} className="text-[#0099ff]"/> <LocaleText id="Kategori" en="Categories" /></div>
          <div className="flex items-center gap-3"><p className="text-[10px] text-[#929cab]">{catalogUnavailable ? <LocaleText id="Katalog sementara tidak tersedia" en="Catalog temporarily unavailable" /> : <>{products.length} <LocaleText id="produk ditemukan" en="listings found" /></>}</p><CurrencySwitcher/></div>
        </div>
        <CategoryBrowser categories={categories} selected={category} search={search} />
        <div className="mt-7 flex items-center justify-between border-b border-[#e6ebf0] pb-4"><div><h2 className="text-lg font-semibold tracking-tight"><LocaleText id="Daftar produk" en="Marketplace listings" /></h2><p className="mt-1 text-[10px] text-[#929cab]"><LocaleText id="Produk aktif yang telah disetujui untuk ditampilkan" en="Active listings reviewed and approved by our team" /></p></div><span className="hidden items-center gap-1.5 text-[10px] font-bold text-[#687384] sm:inline-flex"><LocaleText id="Partner Seller melalui undangan" en="Invite-only Partner Seller program" /></span></div>
        {catalogUnavailable ? (
          <div role="alert" className="mt-6 rounded-[26px] border border-amber-200 bg-amber-50 px-6 py-12 text-center">
            <h2 className="text-lg font-semibold tracking-tight"><LocaleText id="Katalog sedang mengalami gangguan" en="The catalog is temporarily unavailable" /></h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#687384]"><LocaleText id="Produk tidak dapat dimuat saat ini. Silakan muat ulang halaman beberapa saat lagi." en="Listings could not be loaded right now. Please refresh this page in a little while." /></p>
          </div>
        ) : <CatalogGrid products={products}/>}
      </section>
      <footer className="mt-10 border-t border-[#e9edf2] bg-white"><div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 px-5 py-8 text-[10px] text-[#929cab] sm:flex-row sm:px-8 lg:px-12"><Link href="/" className="font-black tracking-[.18em] text-[#111318]">EXGARASI<span className="text-[#0099ff]">.</span></Link><span>© {new Date().getFullYear()} EXGARASI · <LocaleText id="Marketplace otomotif." en="Automotive marketplace." /></span></div></footer>
    </main>
  );
}
