import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { normalizeWhatsAppPhone } from "@/lib/seller-whatsapp-otp";
import { SellerVerificationForm } from "./verification-form";
import { SellerWhatsAppVerification } from "./whatsapp-verification";
import { SellerBulkCsv } from "./bulk-csv";
import { SellerInventoryAdjustments } from "./inventory-adjustments";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import Link from "next/link";
import { LocaleText } from "@/components/locale-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SellerDashboard() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") {
    redirect("/sign-in?callbackURL=%2Fseller%2Fdashboard");
  }
  // A valid login alone is not seller authorization. Require the seller role
  // before rendering seller workspace or querying seller-owned records.
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) {
    redirect("https://exgarasi.id/account/dashboard");
  }

  const whatsapp = await withAuthenticatedDb(async (tx) => {
    const rows = await tx`select phone, whatsapp_verified_at, whatsapp_verified_phone from public.users where id=${user.id}::uuid limit 1`;
    const row = rows[0];
    const normalizedPhone = row?.phone == null ? null : normalizeWhatsAppPhone(String(row.phone));
    return { phone: row?.phone == null ? "" : String(row.phone), verified: Boolean(row?.whatsapp_verified_at && normalizedPhone && row.whatsapp_verified_phone === normalizedPhone) };
  });
  const stores = await withAuthenticatedDb((tx) => tx`
    select s.id,s.name,s.slug,s.status,
      (select count(*)::int from public.listings l where l.store_id=s.id) as listing_count,
      (select count(*)::int from public.sub_orders so where so.store_id=s.id) as order_count
    from public.stores s where s.owner_user_id=${user.id}::uuid
      or exists(select 1 from public.store_members sm where sm.store_id=s.id and sm.user_id=${user.id}::uuid)
    order by s.created_at desc
  `);

  const inventoryRows = await withAuthenticatedDb((tx) => tx`
    select
      l.id as listing_id,
      coalesce(l.title_override, p.title) as title,
      l.seller_sku,
      s.name as store_name,
      coalesce(i.physical_stock, 0) as physical_stock,
      coalesce(i.reserved_stock, 0) as reserved_stock,
      coalesce(i.available_stock, 0) as available_stock
    from public.listings l
    join public.products p on p.id = l.product_id
    join public.stores s on s.id = l.store_id
    left join public.inventories i on i.listing_id = l.id
    left join public.store_members sm
      on sm.store_id = s.id and sm.user_id = ${user.id}::uuid
    where s.status = 'active'
      and l.status <> 'archived'
      and (
        s.owner_user_id = ${user.id}::uuid
        or sm.member_role in ('owner', 'manager', 'catalog', 'fulfillment')
      )
    order by l.updated_at desc
    limit 30
  `);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <div className="mx-auto max-w-6xl px-6 py-10">
      <p className="text-xs font-bold tracking-[.25em] text-sky-600"><LocaleText id="PUSAT MITRA" en="SELLER CENTER" /></p>
      <h1 className="mt-2 text-3xl font-black"><LocaleText id="Dasbor penjual" en="Seller dashboard" /></h1>
      <p className="mt-2 text-sm text-gray-500"><LocaleText id="Selamat datang" en="Welcome" />, {user.full_name}</p>

      <SellerWhatsAppVerification phone={whatsapp.phone} verified={whatsapp.verified} />

      <div className="mt-6 flex flex-wrap gap-3">
        {stores.some((store) => store.status === "active") ? <Link href="/seller/listings/new" className="inline-flex items-center rounded-full bg-[#111318] px-5 py-3 text-xs font-bold text-white hover:bg-[#168cf0]"><LocaleText id="+ Tambah listing kendaraan" en="+ Add vehicle listing" /></Link> : null}
        {stores.length > 0 ? <a href="/api/seller/listings/export" className="inline-flex items-center rounded-full border border-gray-300 bg-white px-5 py-3 text-xs font-bold text-gray-700 hover:border-[#168cf0] hover:text-[#168cf0]"><LocaleText id="Ekspor listing CSV" en="Export listings CSV" /></a> : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/seller/listings" className="inline-flex items-center rounded-full border border-gray-300 bg-white px-5 py-3 text-xs font-bold text-gray-700 hover:border-[#168cf0] hover:text-[#168cf0]">Kelola produk & stok</Link>
        <Link href="/seller/orders" className="inline-flex items-center rounded-full border border-gray-300 bg-white px-5 py-3 text-xs font-bold text-gray-700 hover:border-[#168cf0] hover:text-[#168cf0]">Kelola pesanan & pengiriman</Link>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {stores.map((store) => <section key={store.id} className="rounded-2xl border bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-xl font-bold">{store.name}</h2><p className="mt-1 text-sm text-gray-500">/{store.slug}</p></div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">{store.status}</span>
          </div>
          <div className="mt-6 flex gap-8">
            <div><p className="text-xs text-gray-500"><LocaleText id="Produk" en="Listings" /></p><p className="text-2xl font-black">{store.listing_count}</p></div>
            <div><p className="text-xs text-gray-500"><LocaleText id="Pesanan" en="Orders" /></p><p className="text-2xl font-black">{store.order_count}</p></div>
          </div>
        </section>)}
        {stores.length === 0 && <section className="rounded-2xl border bg-white p-8">
          <h2 className="font-bold"><LocaleText id="Belum ada toko mitra" en="No partner store yet" /></h2>
          <p className="mt-2 text-sm text-gray-500"><LocaleText id="Akses penjual hanya melalui undangan. Hubungi admin EXGARASI untuk mendapatkan undangan." en="Seller access is invitation-only. Contact EXGARASI admin to receive an invitation." /></p>
        </section>}
      </div>

      {stores.length > 0 && <SellerInventoryAdjustments rows={inventoryRows.map((row) => ({
        listingId: String(row.listing_id),
        title: String(row.title),
        sku: String(row.seller_sku),
        storeName: String(row.store_name),
        physicalStock: Number(row.physical_stock),
        reservedStock: Number(row.reserved_stock),
        availableStock: Number(row.available_stock),
      }))} />}
      {stores.length > 0 && <SellerBulkCsv stores={stores.map((store) => ({ id: String(store.id), name: String(store.name), status: String(store.status) }))} />}
      {stores.length > 0 && <SellerVerificationForm stores={stores.map((store) => ({ id: String(store.id), name: String(store.name), status: String(store.status) }))} />}
    </div>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
