import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { resolvePublicImageUrl } from "@/lib/image-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AttributeMap = Record<string, unknown>;

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Tidak dicantumkan";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function AttributeList({ title, attributes }: { title: string; attributes: unknown }) {
  const entries = attributes && typeof attributes === "object" && !Array.isArray(attributes)
    ? Object.entries(attributes as AttributeMap)
    : [];
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="font-semibold">{title}</h2>
      {entries.length ? (
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {entries.map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="text-xs font-medium text-gray-500">{key}</dt>
              <dd className="mt-1 break-words text-sm text-gray-900">{displayValue(value)}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="mt-3 text-sm text-gray-500">Tidak ada atribut tersimpan.</p>}
    </section>
  );
}

export default async function AdminListingDetailPage({
  params,
}: {
  params: Promise<{ listingId: string }>;
}) {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/");
  if (!access.roles.some((role) => role === "admin" || role === "super_admin")) notFound();

  const { listingId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(listingId)) notFound();

  const result = await withAuthenticatedDb(async (tx) => {
    const rows = await tx`
      select l.id, l.product_id, l.seller_sku,
        coalesce(l.title_override, p.title) as title,
        coalesce(l.description_override, p.description, '') as description,
        l.price_amount::text as price_amount, l.currency, l.condition::text as condition,
        l.status::text as listing_status, p.moderation_status, l.attributes as listing_attributes,
        p.attributes as product_attributes, p.product_type,
        c.name as category_name, b.name as brand_name, s.name as store_name,
        coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::integer as available_stock,
        i.physical_stock, i.reserved_stock
      from public.listings l
      join public.products p on p.id = l.product_id
      join public.stores s on s.id = l.store_id
      left join public.categories c on c.id = p.category_id
      left join public.brands b on b.id = p.brand_id
      left join public.inventories i on i.listing_id = l.id
      where l.id = ${listingId}::uuid
      limit 1
    `;
    if (!rows.length) return null;
    const photos = await tx`
      select object_key, alt_text from public.listing_images
      where listing_id = ${listingId}::uuid
      order by sort_order asc, created_at asc
    `;
    return { listing: rows[0], photos };
  });

  if (!result) notFound();
  const { listing, photos } = result;
  const title = String(listing.title ?? "Listing");
  const currency = String(listing.currency ?? "IDR");
  const price = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(listing.price_amount ?? 0));

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
      <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
      <AdminWorkspaceNav roles={access.roles} />
      <section className="mx-auto max-w-7xl px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/admin/catalog" className="text-sm font-semibold text-sky-700 hover:underline">← Kembali ke moderasi katalog</Link>
            <p className="mt-5 text-xs font-bold uppercase tracking-[.2em] text-sky-700">Tinjauan listing · Read only</p>
            <h1 className="mt-2 break-words text-2xl font-bold sm:text-3xl">{title}</h1>
            <p className="mt-2 text-sm text-gray-600">{String(listing.store_name)} · SKU {String(listing.seller_sku)}</p>
          </div>
          <Link href={`/admin/audit?domain=catalog&resourceId=${encodeURIComponent(listingId)}`} className="rounded-lg border border-sky-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50">Riwayat audit</Link>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
          <section aria-label="Galeri listing" className="rounded-2xl border border-gray-200 bg-white p-4">
            <h2 className="font-semibold">Foto produk ({photos.length})</h2>
            {photos.length ? (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo, index) => {
                  const imageUrl = resolvePublicImageUrl(String(photo.object_key ?? ""));
                  return (
                    <li key={`${String(photo.object_key)}-${index}`} className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                      {imageUrl ? (
                        <Image src={imageUrl} alt={String(photo.alt_text || `Foto ${index + 1} untuk ${title}`)} width={480} height={360} unoptimized className="aspect-square w-full object-contain" />
                      ) : (
                        <div role="img" aria-label={String(photo.alt_text || `Foto ${index + 1} tidak dapat ditampilkan`)} className="flex aspect-square items-center justify-center p-3 text-center text-xs text-gray-500">Foto tersimpan; URL gambar tidak tersedia.</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-3 text-sm text-gray-500">Listing ini tidak memiliki foto.</p>}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="font-semibold">Ringkasan moderasi</h2>
            <dl className="mt-4 grid gap-4 text-sm">
              <div><dt className="text-xs text-gray-500">Status listing</dt><dd className="mt-1 font-medium">{String(listing.listing_status)}</dd></div>
              <div><dt className="text-xs text-gray-500">Status moderasi</dt><dd className="mt-1 font-medium">{String(listing.moderation_status)}</dd></div>
              <div><dt className="text-xs text-gray-500">Harga</dt><dd className="mt-1 font-medium">{price}</dd></div>
              <div><dt className="text-xs text-gray-500">Kondisi</dt><dd className="mt-1 font-medium">{String(listing.condition ?? "Tidak dicantumkan")}</dd></div>
              <div><dt className="text-xs text-gray-500">Kategori / merek</dt><dd className="mt-1 font-medium">{String(listing.category_name ?? "Tidak dicantumkan")} · {String(listing.brand_name ?? "Tidak dicantumkan")}</dd></div>
              <div><dt className="text-xs text-gray-500">Jenis produk</dt><dd className="mt-1 font-medium">{String(listing.product_type ?? "Tidak dicantumkan")}</dd></div>
              <div><dt className="text-xs text-gray-500">Stok fisik · dipesan · tersedia</dt><dd className="mt-1 font-medium">{displayValue(listing.physical_stock)} · {displayValue(listing.reserved_stock)} · {displayValue(listing.available_stock)}</dd></div>
              <div><dt className="text-xs text-gray-500">ID produk / listing</dt><dd className="mt-1 break-all font-mono text-xs">{String(listing.product_id)} / {listingId}</dd></div>
            </dl>
          </section>
        </div>

        <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="font-semibold">Deskripsi tersimpan</h2>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">{String(listing.description || "Tidak ada deskripsi.")}</p>
        </section>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <AttributeList title="Atribut master produk" attributes={listing.product_attributes} />
          <AttributeList title="Atribut khusus listing" attributes={listing.listing_attributes} />
        </div>
        <p role="note" className="mt-5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          Halaman ini hanya menampilkan data tersimpan. Perubahan status listing tetap memakai alur moderasi yang tersedia pada antrean katalog.
        </p>
      </section>
      <WorkspaceFooter workspace="Admin" />
    </main>
  );
}
