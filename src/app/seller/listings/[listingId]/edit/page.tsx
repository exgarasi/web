import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { SellerListingEditForm } from "./seller-listing-edit-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function SellerListingEditPage({ params }: { params: Promise<{ listingId: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");
  const { listingId } = await params;
  if (!uuid.test(listingId)) redirect("/seller/listings");

  const rows = await withAuthenticatedDb((tx) => tx`
    select l.id,l.store_id,l.seller_sku,coalesce(l.title_override,p.title) as title,
      coalesce(l.description_override,p.description,'') as description,
      l.condition::text as condition,l.price_amount::text as price_amount,l.currency,
      coalesce(i.physical_stock,0)::int as physical_stock,
      coalesce(i.reserved_stock,0)::int as reserved_stock,
      l.status::text as status,s.name as store_name,
      (select count(*)::int from public.listing_images li where li.listing_id=l.id) as image_count
    from public.listings l
    join public.products p on p.id=l.product_id
    join public.stores s on s.id=l.store_id
    left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
    left join public.inventories i on i.listing_id=l.id
    where l.id=${listingId}::uuid and s.status='active'
      and (s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','catalog'))
    limit 1
  `);
  if (!rows.length || String(rows[0].status) === "archived") redirect("/seller/listings");
  const row = rows[0];
  const galleryRows = await withAuthenticatedDb((tx) => tx`
    select li.object_key,li.alt_text
    from public.listing_images li
    where li.listing_id=${listingId}::uuid
    order by li.sort_order,li.created_at
    limit 5
  `);
  const existingImages = galleryRows.flatMap((image) => {
    const url = resolvePublicImageUrl(String(image.object_key));
    return url ? [{ url, alt: String(image.alt_text || "Foto produk tersimpan") }] : [];
  });
  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <section className="mx-auto max-w-4xl px-5 py-8 sm:px-8 lg:py-12">
      <Link href="/seller/listings" className="text-xs font-semibold text-sky-700 hover:underline">← Kembali ke produk & stok</Link>
      <p className="mt-5 text-[10px] font-bold tracking-[.2em] text-sky-600">SELLER / EDIT PRODUK</p>
      <h1 className="mt-2 text-3xl font-black">Edit produk</h1>
      <p className="mt-2 text-sm text-gray-500">{String(row.title)} · {String(row.store_name)} · {Number(row.image_count)} foto</p>
      <SellerListingEditForm listing={{
        id: String(row.id), sellerSku: String(row.seller_sku), title: String(row.title),
        description: String(row.description ?? ""), condition: String(row.condition),
        priceAmount: String(row.price_amount), currency: String(row.currency).trim(),
        stock: Number(row.physical_stock), reservedStock: Number(row.reserved_stock),
        imageCount: Number(row.image_count), existingImages,
      }} />
    </section>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
