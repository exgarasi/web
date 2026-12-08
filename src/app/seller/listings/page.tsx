import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { ListingDeactivate } from "./listing-deactivate";
import { SellerWorkspaceNav } from "../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const labels: Record<string,string> = {
  draft:"Draft", pending_review:"Menunggu moderasi", active:"Aktif",
  rejected:"Ditolak", archived:"Diarsipkan",
};

export default async function SellerListingsPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");

  const activeStores = await withAuthenticatedDb(tx => tx`
    select s.id from public.stores s
    left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
    where s.status='active' and (
      s.owner_user_id=${user.id}::uuid
      or sm.member_role in ('owner','manager','catalog')
    )
    limit 1
  `);

  const rows = await withAuthenticatedDb(tx => tx`
    select l.id, l.seller_sku, coalesce(l.title_override,p.title) as title,
      l.price_amount::text as price_amount, l.currency, l.status::text as status,
      p.moderation_status, s.name as store_name,
      coalesce(i.physical_stock,0)::int as physical_stock,
      coalesce(i.reserved_stock,0)::int as reserved_stock,
      coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0)::int as available_stock,
      (s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','catalog')) as can_manage_listing
    from public.listings l
    join public.products p on p.id=l.product_id
    join public.stores s on s.id=l.store_id
    left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
    left join public.inventories i on i.listing_id=l.id
    where s.owner_user_id=${user.id}::uuid
       or sm.member_role in ('owner','manager','catalog','fulfillment')
    order by l.updated_at desc
    limit 100
  `);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <SellerWorkspaceNav active="products" />
    <section className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/seller/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Seller Center</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold tracking-[.2em] text-sky-600">SELLER / INVENTORY</p><h1 className="mt-2 text-3xl font-black">Produk & stok</h1><p className="mt-2 text-sm text-gray-500">Kelola listing, pantau moderasi, dan lihat stok tersedia.</p></div>
        {activeStores.length ? <div className="flex flex-wrap gap-2">
          <Link href="/seller/catalog-products/new" className="rounded-xl bg-brand-primary px-5 py-3 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">+ Produk katalog</Link>
          <Link href="/seller/listings/new" className="rounded-xl bg-brand-primary px-5 py-3 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">+ Listing kendaraan</Link>
        </div> : null}
      </div>
      {rows.length===0 ? <div className="mt-8 rounded-2xl border bg-white p-10 text-center text-sm text-gray-500">Belum ada listing untuk toko Anda.</div> : <div className="mt-8 space-y-3">
        {rows.map(row=><article key={String(row.id)} className="rounded-2xl border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-bold">{String(row.title)}</h2><p className="mt-1 text-xs text-gray-500">{String(row.seller_sku)} · {String(row.store_name)}</p></div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{labels[String(row.status)]??String(row.status)}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-xs sm:grid-cols-4">
            <div><p className="text-gray-500">Harga</p><p className="mt-1 font-bold">{new Intl.NumberFormat("id-ID",{style:"currency",currency:String(row.currency).trim(),maximumFractionDigits:0}).format(Number(row.price_amount))}</p></div>
            <div><p className="text-gray-500">Stok fisik</p><p className="mt-1 font-bold">{Number(row.physical_stock)}</p></div>
            <div><p className="text-gray-500">Direservasi</p><p className="mt-1 font-bold">{Number(row.reserved_stock)}</p></div>
            <div><p className="text-gray-500">Tersedia</p><p className="mt-1 font-bold">{Number(row.available_stock)}</p></div>
          </div>
          <p className="mt-3 text-xs text-gray-500">Status moderasi: {String(row.moderation_status)}</p>
          {Boolean(row.can_manage_listing) && String(row.status) !== "archived" ? <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4"><Link href={`/seller/listings/${row.id}/edit`} className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Edit produk</Link><ListingDeactivate listingId={String(row.id)} title={String(row.title)} /></div> : null}
        </article>)}
      </div>}
    </section>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
