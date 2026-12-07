import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, MessageCircle, Store } from "lucide-react";
import { AccountHeader } from "@/components/account-header";
import { LocaleText } from "@/components/locale-text";
import { getCurrentUser } from "@/lib/current-user";
import { getDatabase } from "@/db";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { getPublicViewer } from "@/lib/public-viewer";
import { CatalogGrid, type CatalogProduct } from "@/app/catalog/catalog-grid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

function toWhatsAppHref(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const international = phone.trim().startsWith("+") || digits.startsWith("62")
    ? digits
    : digits.startsWith("0")
      ? `62${digits.slice(1)}`
      : `62${digits}`;
  return /^\d{8,15}$/.test(international) ? `https://wa.me/${international}` : null;
}

export default async function PublicStoreProfile({ params }: Props) {
  const [{ slug }, user] = await Promise.all([params, getPublicViewer(getCurrentUser)]);
  const db = await getDatabase();
  let store: { id: string; name: string; slug: string; storeType: string; description: string | null; photoUrl: string | null; supportPhone: string | null; verified: boolean } | null = null;
  let products: CatalogProduct[] = [];
  try {
    const stores = await db.sql`
      select id, name, slug, store_type::text as store_type, description, logo_object_key, support_phone, approved_at
      from public.stores
      where slug=${slug} and status='active'
        and ((store_type='official' and slug='exgarasi-official')
          or (store_type='partner' and approved_at is not null))
      limit 1
    `;
    if (stores.length) {
      const row = stores[0];
      const runtimeEnv = getCloudflareContext().env as unknown as Record<string, string | undefined>;
      const storeType = String(row.store_type);
      const officialWhatsapp = process.env.EXGARASI_OFFICIAL_WHATSAPP?.trim()
        || runtimeEnv.EXGARASI_OFFICIAL_WHATSAPP?.trim()
        || null;
      store = {
        id: String(row.id),
        name: String(row.name),
        slug: String(row.slug),
        storeType,
        description: row.description ? String(row.description) : null,
        photoUrl: resolvePublicImageUrl(row.logo_object_key ? String(row.logo_object_key) : null),
        supportPhone: storeType === "official" ? officialWhatsapp : row.support_phone ? String(row.support_phone) : null,
        verified: storeType === "official" || row.approved_at !== null,
      };
      const listings = await db.sql`
        select l.id, l.seller_sku, coalesce(l.title_override, p.title) as title,
          coalesce(l.description_override, p.description) as description,
          l.price_amount::text as price_amount, l.currency, l.condition::text as condition,
          p.product_type, p.attributes as product_attributes, l.attributes as listing_attributes,
          c.name as category_name, b.name as brand_name,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as stock,
          (select li.object_key from public.listing_images li where li.listing_id=l.id order by li.sort_order, li.created_at limit 1) as image_url
        from public.listings l
        join public.products p on p.id=l.product_id
        left join public.categories c on c.id=p.category_id
        left join public.brands b on b.id=p.brand_id
        left join public.inventories i on i.listing_id=l.id
        where l.store_id=${row.id}::uuid and l.status='active' and p.moderation_status='approved'
        order by l.created_at desc
        limit 48
      `;
      products = listings.map((item) => ({
        id: String(item.id),
        sku: String(item.seller_sku),
        title: String(item.title),
        description: item.description ? String(item.description) : null,
        priceAmount: Number(item.price_amount),
        currency: String(item.currency),
        condition: String(item.condition),
        productType: String(item.product_type),
        categoryName: item.category_name ? String(item.category_name) : null,
        brandName: item.brand_name ? String(item.brand_name) : null,
        storeName: String(row.name),
        stock: Number(item.stock ?? 0),
        imageUrl: resolvePublicImageUrl(item.image_url ? String(item.image_url) : null),
        attributes: { ...(item.product_attributes as Record<string, unknown> ?? {}), ...(item.listing_attributes as Record<string, unknown> ?? {}) },
      }));
    }
  } finally {
    await db.close();
  }

  if (!store) notFound();
  const whatsappHref = toWhatsAppHref(store.supportPhone);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    {user ? <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} /> : <header className="border-b border-gray-200 bg-white"><div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5"><Link href="/" className="text-xl font-black tracking-[.2em]">EXGARASI<span className="text-sky-500">.</span></Link><Link href="/catalog" className="text-sm font-semibold text-gray-600 hover:text-sky-600"><LocaleText id="Jelajahi katalog" en="Browse catalog" /></Link></div></header>}
    <section className="border-b border-[#e8edf2] bg-white">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
        <Link href="/catalog" className="text-xs font-semibold text-gray-500 hover:text-sky-600">← <LocaleText id="Kembali ke katalog" en="Back to catalog" /></Link>
        <div className="mt-7 flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-[28px] border border-gray-100 bg-slate-100 text-slate-300 shadow-sm sm:h-36 sm:w-36">
            {store.photoUrl ? <div role="img" aria-label={`Foto profil ${store.name}`} className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url("${store.photoUrl}")` }} /> : <Store size={42} aria-hidden="true" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-[.22em] text-sky-600">{store.storeType === "official" ? "EXGARASI / OFFICIAL STORE" : "EXGARASI / SELLER"}</p>
            <h1 className="mt-2 break-words text-3xl font-black tracking-tight sm:text-4xl">{store.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {store.verified ? <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"><BadgeCheck size={15} fill="currentColor" className="text-blue-600"/><span className="text-blue-700"><LocaleText id="ID terverifikasi" en="ID verified" /></span></span> : null}
              {whatsappHref && store.supportPhone ? <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#001424] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><MessageCircle size={15}/><span>{store.supportPhone}</span><span className="sr-only"><LocaleText id="Hubungi melalui WhatsApp" en="Contact on WhatsApp" /></span></a> : null}
            </div>
            {store.description ? <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-gray-600">{store.description}</p> : null}
          </div>
          {whatsappHref ? <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#001424] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><MessageCircle size={17}/><LocaleText id="Chat WhatsApp" en="WhatsApp seller" /></a> : null}
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-11">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e6ebf0] pb-4"><div><p className="text-[10px] font-bold tracking-[.18em] text-sky-600">SELLER CATALOG</p><h2 className="mt-1 text-2xl font-bold tracking-tight"><LocaleText id="Produk dari" en="Products from" /> {store.name}</h2></div><p className="text-xs text-gray-500">{products.length} <LocaleText id="produk aktif" en="active listings" /></p></div>
      <CatalogGrid products={products}/>
    </section>
    <footer className="mt-8 border-t border-gray-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 py-7 text-[10px] text-gray-400 sm:flex-row"><Link href="/" className="font-black tracking-[.18em] text-gray-900">EXGARASI<span className="text-sky-500">.</span></Link><span>© {new Date().getFullYear()} EXGARASI</span></div></footer>
  </main>;
}
