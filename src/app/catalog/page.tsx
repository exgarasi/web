import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Search, SlidersHorizontal } from "lucide-react";
import { CurrencySwitcher, LanguageSwitcher } from "@/components/locale-provider";
import { LocaleText } from "@/components/locale-text";
import { MarketplaceSearchInput } from "@/components/marketplace-search-input";
import { getDatabase } from "@/db";
import { CatalogGrid, type CatalogProduct } from "./catalog-grid";
import { getCurrentUser } from "@/lib/current-user";
import { AccountHeader } from "@/components/account-header";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { buildCatalogHref, catalogPageSize, parseCatalogQuery, type CatalogSearchParams } from "@/lib/catalog-query";
import { getPublicViewer } from "@/lib/public-viewer";
import { CategoryBrowser } from "./category-browser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = Promise<CatalogSearchParams>;

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, user] = await Promise.all([searchParams, getPublicViewer(getCurrentUser)]);
  const filters = parseCatalogQuery(params);
  const { q: search, category, type: productType, condition, availability, currency, sort, page } = filters;
  let products: CatalogProduct[] = [];
  let categories: { id: string; parentId: string | null; name: string; slug: string; children: { id: string; name: string; slug: string }[] }[] = [];
  let catalogUnavailable = false;
  let hasNextPage = false;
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
          and (${category} = '' or c.slug = ${category} or c.parent_id = (select id from public.categories where slug = ${category} limit 1))
          and (${productType} = '' or p.product_type = ${productType})
          and (${condition} = '' or l.condition::text = ${condition})
          and (${availability} = 'all'
            or (${availability} = 'in_stock' and coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0) > 0)
            or (${availability} = 'out_of_stock' and coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0) <= 0))
          and (${currency} = '' or l.currency = ${currency})
        order by
          case when ${sort} = 'price_low_high' then l.price_amount end asc,
          case when ${sort} = 'price_high_low' then l.price_amount end desc,
          l.created_at desc, l.id asc
        limit ${catalogPageSize + 1} offset ${(page - 1) * catalogPageSize}
      `,
      db.sql`
        select id, parent_id, name, slug from public.categories
        where is_active = true and vertical = 'automotive'
        order by sort_order, name
      `,
    ]);
    hasNextPage = rows.length > catalogPageSize;
    products = rows.slice(0, catalogPageSize).map((row) => ({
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
    }));
    categories = categoryItems.filter((item) => !item.parentId).map((parent) => ({
      ...parent,
      children: categoryItems.filter((child) => child.parentId === parent.id),
    }));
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
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8 lg:px-12">
          <Link href="/" className="flex items-center gap-1.5 sm:gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-[13px] font-black tracking-[-.08em] text-white">EX</span><span className="text-[14px] font-black tracking-[.08em] sm:text-[18px] sm:tracking-[.16em]">EXGARASI<span className="text-[#0099ff]">.</span></span></Link>
          <div className="flex shrink-0 items-center gap-2"><LanguageSwitcher/><Link href="/sign-in" className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-[#111318] px-3 py-2.5 text-[12px] font-bold leading-none !text-white transition hover:bg-[#0099ff] sm:px-5"><LocaleText id="Masuk" en="Sign in" /></Link></div>
        </div>
      </header>
      )}
      <section className="border-b border-[#e9edf2] bg-white">
        <div className="mx-auto max-w-[1440px] px-5 pb-9 pt-8 sm:px-8 sm:pb-12 lg:px-12">
          <Link href="/" className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#8993a1] transition hover:text-[#0099ff]"><ArrowLeft size={13}/> <LocaleText id="Beranda" en="Home" /></Link>
          <div className="mt-7 flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div><p className="text-[10px] font-bold tracking-[.25em] text-[#0099ff]">EXGARASI / MARKETPLACE</p><h1 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl"><LocaleText id="Temukan pilihanmu" en="Explore the marketplace" /><span className="text-[#0099ff]">.</span></h1><p className="mt-3 max-w-xl text-[13px] leading-6 text-[#7c8796]"><LocaleText id="Jelajahi mobil, motor, gadget, koleksi hobi, suku cadang, dan aksesori dari EXGARASI Official serta partner pilihan." en="Explore cars, motorcycles, phones, gadgets, hobby collectibles, parts, and accessories from EXGARASI Official and selected partners." /></p></div>
            <form action="/catalog" className="flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-[#dfe5eb] bg-[#f8fafc] p-2 focus-within:border-[#0099ff] focus-within:bg-white">
              <div className="flex min-w-[220px] flex-1 items-center"><Search className="ml-2 shrink-0 text-[#9aa4b2]" size={17}/><MarketplaceSearchInput name="q" defaultValue={search} /></div>
              {category?<input type="hidden" name="category" value={category}/>:null}
              <select name="currency" defaultValue={currency} aria-label="Mata uang" className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs"><option value="">Semua mata uang / All currencies</option><option value="IDR">IDR</option><option value="USD">USD</option></select>
              <select name="type" defaultValue={productType} aria-label="Jenis produk" className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs"><option value="">Semua jenis</option><option value="cars">Mobil / Cars</option><option value="motorcycles">Motor / Motorcycles</option><option value="bicycles">Sepeda / Bicycles</option><option value="scooters">Skuter / Scooters</option><option value="diecast">Diecast</option><option value="parts">Suku cadang / Parts</option><option value="accessory">Aksesori / Accessories</option><option value="lifestyle">Gaya hidup / Lifestyle</option><option value="other">Lainnya / Other</option></select>
              <select name="condition" defaultValue={condition} aria-label="Kondisi" className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs"><option value="">Semua kondisi</option><option value="new">Baru / New</option><option value="used">Bekas / Used</option><option value="refurbished">Refurbished</option></select>
              <select name="availability" defaultValue={availability} aria-label="Ketersediaan" className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs"><option value="all">Semua stok / All stock</option><option value="in_stock">Tersedia / In stock</option><option value="out_of_stock">Habis / Out of stock</option></select>
              <select name="sort" defaultValue={sort} aria-label="Urutkan" className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs"><option value="newest">Terbaru / Newest</option><option value="price_low_high" disabled={!currency}>Harga naik / Price low to high</option><option value="price_high_low" disabled={!currency}>Harga turun / Price high to low</option></select>
              <button className="rounded-lg bg-[#111318] px-4 py-3 text-[11px] font-bold text-white transition hover:bg-[#0099ff]"><LocaleText id="Cari" en="Search" /></button>
            </form>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-[#687384]"><SlidersHorizontal size={14} className="text-[#0099ff]"/> <LocaleText id="Kategori" en="Categories" /></div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end"><p className="min-w-0 text-[10px] text-[#929cab]">{catalogUnavailable ? <LocaleText id="Katalog sementara tidak tersedia" en="Catalog temporarily unavailable" /> : <>{products.length} <LocaleText id="produk di halaman ini" en="listings on this page" /></>}</p><CurrencySwitcher/></div>
        </div>
        <CategoryBrowser categories={categories} selected={category} filters={filters} />
        <div className="mt-7 flex items-center justify-between border-b border-[#e6ebf0] pb-4"><div><h2 className="text-lg font-semibold tracking-tight"><LocaleText id="Daftar produk" en="Marketplace listings" /></h2><p className="mt-1 text-[10px] text-[#929cab]"><LocaleText id="Produk aktif yang telah disetujui untuk ditampilkan" en="Active listings reviewed and approved by our team" /></p></div><Link href="/sign-up" className="hidden items-center gap-1.5 text-[10px] font-bold text-[#008fe8] hover:underline sm:inline-flex"><LocaleText id="Jual di EXGARASI" en="Sell on EXGARASI" /><ArrowUpRight size={13}/></Link></div>
        {catalogUnavailable ? (
          <div role="alert" className="mt-6 rounded-[26px] border border-amber-200 bg-amber-50 px-6 py-12 text-center">
            <h2 className="text-lg font-semibold tracking-tight"><LocaleText id="Katalog sedang mengalami gangguan" en="The catalog is temporarily unavailable" /></h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#687384]"><LocaleText id="Produk tidak dapat dimuat saat ini. Silakan muat ulang halaman beberapa saat lagi." en="Listings could not be loaded right now. Please refresh this page in a little while." /></p>
          </div>
        ) : <>
          <CatalogGrid products={products}/>
          {(page > 1 || hasNextPage) && <nav aria-label="Navigasi halaman katalog" className="mt-8 flex items-center justify-center gap-3">
            {page > 1 ? <Link href={buildCatalogHref(filters, { page: page - 1 })} rel="prev" className="rounded-xl border border-[#dfe5eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#344054] hover:border-[#0099ff]"><LocaleText id="Sebelumnya" en="Previous" /></Link> : null}
            <span className="px-2 text-sm text-[#667085]" aria-current="page"><LocaleText id="Halaman" en="Page" /> {page}</span>
            {hasNextPage ? <Link href={buildCatalogHref(filters, { page: page + 1 })} rel="next" className="rounded-xl border border-[#dfe5eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#344054] hover:border-[#0099ff]"><LocaleText id="Berikutnya" en="Next" /></Link> : null}
          </nav>}
        </>}
      </section>
      <footer className="mt-10 border-t border-[#e9edf2] bg-white"><div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 px-5 py-8 text-[10px] text-[#929cab] sm:flex-row sm:px-8 lg:px-12"><Link href="/" className="font-black tracking-[.18em] text-[#111318]">EXGARASI<span className="text-[#0099ff]">.</span></Link><span>© {new Date().getFullYear()} EXGARASI · <LocaleText id="Marketplace otomotif." en="Automotive marketplace." /></span></div></footer>
    </main>
  );
}

