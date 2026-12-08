import { redirect } from "next/navigation";
import { isUnauthenticatedError } from "@/lib/auth-errors";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerVerificationForm } from "./verification-form";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { StoreProfileManager } from "./store-profile-manager";
import { SellerBulkCsv } from "./bulk-csv";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { SellerInventoryAdjustments } from "./inventory-adjustments";
import Link from "next/link";
import { LocaleText } from "@/components/locale-text";
import { SellerWorkspaceNav } from "../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SellerDashboard() {
  const dashboardData = await (async () => {
    try {
      return await withAuthenticatedDb(async (tx) => {
        const users = await tx`
          select u.id,u.email,u.full_name,u.status,
            coalesce(array_agg(distinct ur.role) filter (where ur.role is not null), '{}') as roles
          from public.users u left join public.user_roles ur on ur.user_id=u.id
          where u.id=public.app_current_user_id()
          group by u.id limit 1
        `;
        const user = users[0];
        if (!user || user.status !== "active") {
          return { kind: "unauthenticated" as const };
        }
        // A valid login alone is not seller authorization. Require the seller
        // role before querying seller-owned records.
        if (!Array.isArray(user.roles) || !user.roles.includes("seller")) {
          return { kind: "not-seller" as const };
        }

        const stores = await tx`
    select s.id,s.name,s.slug,s.status,s.store_type::text as store_type,s.approved_at,
      s.description,
      s.logo_object_key,s.support_phone,
      (s.owner_user_id=${user.id}::uuid or exists(
        select 1 from public.store_members sm where sm.store_id=s.id
          and sm.user_id=${user.id}::uuid and sm.member_role in ('owner','manager')
      )) as can_manage_profile,
      (select count(*)::int from public.listings l where l.store_id=s.id) as listing_count,
      (select count(*)::int from public.sub_orders so where so.store_id=s.id) as order_count
    from public.stores s where s.owner_user_id=${user.id}::uuid
      or exists(select 1 from public.store_members sm where sm.store_id=s.id and sm.user_id=${user.id}::uuid)
    order by s.created_at desc
  `;
        const catalogCategories = await tx`
    select c.id,c.name from public.categories c
    left join public.categories root on root.id=c.parent_id
    where c.is_active and c.vertical='automotive' and (
      (c.parent_id is null and c.slug like 'catalog-%')
      or (c.parent_id is not null and root.parent_id is null and root.is_active=true and root.vertical='automotive' and root.slug like 'catalog-%')
    ) and (
      select count(*) from public.categories matching
      left join public.categories matching_root on matching_root.id=matching.parent_id
      where matching.is_active and lower(matching.name)=lower(c.name) and (
        (matching.parent_id is null and matching.slug like 'catalog-%')
        or (matching.parent_id is not null and matching_root.parent_id is null and matching_root.is_active=true and matching_root.slug like 'catalog-%')
      )
    )=1
    order by c.sort_order,c.name
  `;
        const listings = await tx`
      select count(*)::int as total,
        count(*) filter (where l.status='active' and p.moderation_status='approved' and s.status='active')::int as active,
        count(*) filter (where l.status='draft')::int as draft,
        count(*) filter (where l.status='pending_review' or p.moderation_status in ('pending','pending_review'))::int as pending,
        count(*) filter (where l.status='rejected' or p.moderation_status='rejected')::int as rejected,
        count(*) filter (where l.status='active' and p.moderation_status='approved' and s.status='active' and coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0)<=0)::int as out_of_stock,
        count(*) filter (where l.status='active' and p.moderation_status='approved' and s.status='active' and coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0) between 1 and 5)::int as low_stock
      from public.listings l
      join public.products p on p.id=l.product_id
      join public.stores s on s.id=l.store_id
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      left join public.inventories i on i.listing_id=l.id
      where s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','catalog','fulfillment')
    `;
        const orders = await tx`
      select count(*) filter (where so.status='awaiting_fulfillment')::int as awaiting,
        count(*) filter (where so.status='processing')::int as processing,
        count(*) filter (where so.status='ready_to_ship')::int as ready_to_ship,
        count(*) filter (where so.status='shipped')::int as shipped,
        count(*) filter (where so.status='completed')::int as completed
      from public.sub_orders so
      join public.orders o on o.id=so.order_id
      join public.stores s on s.id=so.store_id
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      where s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','fulfillment')
    `;
        const recentOrders = await tx`
      select so.id,so.sub_order_number,so.status::text as status,o.order_number,o.placed_at,
        s.name as store_name,
        (select sh.tracking_number from public.shipments sh where sh.sub_order_id=so.id order by sh.created_at desc limit 1) as tracking_number
      from public.sub_orders so
      join public.orders o on o.id=so.order_id
      join public.stores s on s.id=so.store_id
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      where s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','fulfillment')
      order by o.placed_at desc,so.created_at desc limit 5
    `;
        const payouts = await tx`
      select count(*)::int as total,
        count(*) filter (where p.status in ('pending','processing'))::int as in_progress,
        max(p.requested_at) as latest_requested_at
      from public.payouts p
      join public.stores s on s.id=p.store_id
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      where s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','finance')
    `;
        const inventoryRows = await tx`
      select l.id as listing_id,coalesce(l.title_override,p.title) as title,l.seller_sku,
        s.name as store_name,coalesce(i.physical_stock,0)::int as physical_stock,
        coalesce(i.reserved_stock,0)::int as reserved_stock,
        coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0)::int as available_stock
      from public.listings l
      join public.products p on p.id=l.product_id
      join public.stores s on s.id=l.store_id
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      left join public.inventories i on i.listing_id=l.id
      where l.status='active' and p.moderation_status='approved' and s.status='active'
        and (s.owner_user_id=${user.id}::uuid or sm.member_role in ('owner','manager','catalog','fulfillment'))
      order by coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0) asc,l.updated_at desc limit 30
    `;
        return {
          kind: "ready" as const,
          user,
          stores,
          catalogCategories,
          operations: { listing: listings[0], order: orders[0], recentOrders, payout: payouts[0], inventoryRows },
        };
      });
    } catch (error) {
      if (isUnauthenticatedError(error)) return { kind: "unauthenticated" as const };
      throw error;
    }
  })();

  if (dashboardData.kind === "unauthenticated") {
    redirect("/sign-in?callbackURL=%2Fseller%2Fdashboard");
  }
  if (dashboardData.kind === "not-seller") {
    redirect("https://exgarasi.id/account/dashboard");
  }

  const { user, stores, catalogCategories, operations } = dashboardData;
  const listingStats = operations.listing;
  const orderStats = operations.order;
  const payoutStats = operations.payout;
  const inventoryRows = operations.inventoryRows.map((row) => ({
    listingId: String(row.listing_id), title: String(row.title), sku: String(row.seller_sku),
    storeName: String(row.store_name), physicalStock: Number(row.physical_stock),
    reservedStock: Number(row.reserved_stock), availableStock: Number(row.available_stock),
  }));
  const storeStatusLabels: Record<string, string> = {
    active: "Aktif", pending: "Menunggu verifikasi", pending_review: "Menunggu verifikasi",
    rejected: "Perlu perbaikan", suspended: "Ditangguhkan", inactive: "Tidak aktif",
  };
  const orderStatusLabels: Record<string, string> = {
    awaiting_fulfillment: "Menunggu diproses", processing: "Sedang diproses",
    ready_to_ship: "Siap dikirim", shipped: "Dikirim", completed: "Selesai",
    cancelled: "Dibatalkan", refunded: "Dikembalikan",
  };
  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]"><AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" /><SellerWorkspaceNav active="dashboard" /><div className="mx-auto max-w-6xl px-6 py-10">
    <p className="text-xs font-bold tracking-[.25em] text-sky-600"><LocaleText id="PUSAT MITRA" en="SELLER CENTER" /></p><h1 className="mt-2 text-3xl font-black"><LocaleText id="Dasbor penjual" en="Seller dashboard" /></h1><p className="mt-2 text-sm text-gray-500"><LocaleText id="Selamat datang" en="Welcome" />, {user.full_name}</p>
    {stores.length > 0 ? <section aria-label="Aksi cepat Seller" className="mt-6 rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500"><LocaleText id="Aksi cepat" en="Quick actions" /></h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {stores.some((store)=>store.status==="active") ? <>
          <Link href="/seller/catalog-products/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="+ Produk katalog" en="+ Catalog product" /></Link>
          <Link href="/seller/listings/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="+ Listing kendaraan" en="+ Vehicle listing" /></Link>
        </> : null}
        <a href="#seller-bulk-import" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="Unggah CSV" en="Upload CSV" /></a>
        <a href="#seller-store-profile" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="Atur profil toko" en="Store profile" /></a>
        <a href="#seller-verification" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="Status verifikasi" en="Verification status" /></a>
      </div>
    </section> : null}
    {stores.length>0 ? <>
      <section aria-labelledby="seller-operations-title" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">Ringkasan operasional</p><h2 id="seller-operations-title" className="mt-1 text-xl font-black">Yang perlu Anda perhatikan</h2><p className="mt-1 text-sm text-gray-500">Angka berasal dari toko dan listing yang dapat diakses akun Anda.</p></div><Link href="/seller/orders" className="text-sm font-bold text-sky-700 hover:underline">Buka semua pesanan →</Link></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Link href="/seller/orders" className="rounded-2xl border border-gray-200 bg-white p-5 hover:border-sky-400"><p className="text-xs font-semibold text-gray-500">Pesanan perlu diproses</p><p className="mt-2 text-3xl font-black">{Number(orderStats?.awaiting ?? 0)+Number(orderStats?.processing ?? 0)}</p><p className="mt-1 text-xs text-gray-500">{Number(orderStats?.awaiting ?? 0)} baru · {Number(orderStats?.processing ?? 0)} sedang diproses</p></Link>
          <Link href="/seller/orders" className="rounded-2xl border border-gray-200 bg-white p-5 hover:border-sky-400"><p className="text-xs font-semibold text-gray-500">Siap dikirim</p><p className="mt-2 text-3xl font-black">{Number(orderStats?.ready_to_ship ?? 0)}</p><p className="mt-1 text-xs text-gray-500">Periksa pengemasan dan konfirmasi pengiriman</p></Link>
          <Link href="/seller/listings" className="rounded-2xl border border-gray-200 bg-white p-5 hover:border-sky-400"><p className="text-xs font-semibold text-gray-500">Produk katalog aktif</p><p className="mt-2 text-3xl font-black">{Number(listingStats?.active ?? 0)}</p><p className="mt-1 text-xs text-gray-500">Dari {Number(listingStats?.total ?? 0)} listing · {Number(listingStats?.pending ?? 0)} menunggu moderasi</p></Link>
          <Link href="/seller/listings" className="rounded-2xl border border-gray-200 bg-white p-5 hover:border-sky-400"><p className="text-xs font-semibold text-gray-500">Perlu cek stok</p><p className="mt-2 text-3xl font-black">{Number(listingStats?.out_of_stock ?? 0)+Number(listingStats?.low_stock ?? 0)}</p><p className="mt-1 text-xs text-gray-500">{Number(listingStats?.out_of_stock ?? 0)} habis · {Number(listingStats?.low_stock ?? 0)} tersisa 1–5</p></Link>
        </div>
        {Number(listingStats?.rejected ?? 0)>0 ? <Link href="/seller/listings" className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"><span><strong>{Number(listingStats?.rejected)} produk ditolak</strong> — periksa alasan moderasi dan perbarui listing.</span><span className="font-bold">Lihat produk →</span></Link> : null}
      </section>
      <section className="mt-6 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4"><div><h2 className="font-bold">Pesanan terbaru</h2><p className="mt-1 text-xs text-gray-500">Menampilkan maksimal 5 sub-order terbaru yang dapat Anda tangani.</p><p className="mt-1 text-xs text-gray-500">Dikirim: {Number(orderStats?.shipped??0)} · Selesai setelah konfirmasi pelanggan: {Number(orderStats?.completed??0)}</p></div><Link href="/seller/orders" className="text-xs font-bold text-sky-700 hover:underline">Semua pesanan</Link></div>
          {operations.recentOrders.length===0 ? <div className="px-5 py-10 text-center"><p className="text-sm font-semibold">Belum ada pesanan</p><p className="mt-1 text-xs text-gray-500">Pesanan pelanggan akan muncul di sini setelah masuk.</p></div> : <ul className="divide-y divide-gray-100">{operations.recentOrders.map((order)=><li key={String(order.id)}><Link href="/seller/orders" className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-gray-50"><div><p className="text-sm font-bold">{String(order.sub_order_number)} <span className="font-normal text-gray-500">· {String(order.order_number)}</span></p><p className="mt-1 text-xs text-gray-500">{String(order.store_name)} · {new Date(String(order.placed_at)).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"})}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{orderStatusLabels[String(order.status)]??String(order.status)}{order.status==="shipped"&&order.tracking_number?` · ${String(order.tracking_number)}`:""}</span></Link></li>)}</ul>}
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold">Produk & moderasi</h2><p className="mt-1 text-xs text-gray-500">Pantau kelayakan katalog dan stok yang tersedia.</p></div><Link href="/seller/listings" className="text-xs font-bold text-sky-700 hover:underline">Kelola</Link></div><dl className="mt-5 space-y-3 text-sm"><div className="flex justify-between"><dt className="text-gray-500">Draft</dt><dd className="font-bold">{Number(listingStats?.draft??0)}</dd></div><div className="flex justify-between"><dt className="text-gray-500">Menunggu moderasi</dt><dd className="font-bold">{Number(listingStats?.pending??0)}</dd></div><div className="flex justify-between"><dt className="text-gray-500">Stok habis</dt><dd className="font-bold">{Number(listingStats?.out_of_stock??0)}</dd></div><div className="flex justify-between"><dt className="text-gray-500">Stok rendah (1–5)</dt><dd className="font-bold">{Number(listingStats?.low_stock??0)}</dd></div></dl><Link href="/seller/catalog-products/new" className="mt-5 inline-flex rounded-lg bg-brand-primary px-4 py-2.5 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">+ Tambah produk katalog</Link></div>
      </section>
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold">Keuangan & pencairan</h2><p className="mt-1 text-xs text-gray-500">Status pembayaran yang tersimpan untuk toko yang Anda kelola.</p></div><Link href="/seller/finance" className="text-xs font-bold text-sky-700 hover:underline">Laporan lengkap</Link></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Payout tercatat</p><p className="mt-1 text-2xl font-black">{Number(payoutStats?.total??0)}</p></div><div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Payout diproses</p><p className="mt-1 text-2xl font-black">{Number(payoutStats?.in_progress??0)}</p></div></div><p className="mt-3 text-xs leading-5 text-gray-500">Saldo tersedia dan permintaan payout belum disediakan backend. Ringkasan ini hanya menunjukkan catatan payout, bukan saldo yang bisa dicairkan. Nilai komisi/net per sub-order tersedia di laporan.</p></div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50 p-5"><h2 className="font-bold text-sky-950">Langkah berikutnya</h2><ul className="mt-3 space-y-2 text-sm text-sky-950"><li>• Proses pesanan baru, lalu siapkan sub-order yang siap dikirim.</li><li>• Pastikan nomor resi dan kurir dimasukkan setelah paket diserahkan.</li><li>• Cek produk yang stoknya rendah atau masih menunggu moderasi.</li></ul><Link href="/seller/orders" className="mt-4 inline-flex rounded-lg bg-brand-primary px-4 py-2.5 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Mulai proses pesanan</Link></div>
      </section>
    </> : null}
    <div className="mt-4 flex flex-wrap gap-3">{stores.some((store)=>store.status==="active") ? <Link href="/seller/listings/new" className="inline-flex items-center rounded-full bg-brand-primary px-5 py-3 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="+ Tambah listing kendaraan" en="+ Add vehicle listing" /></Link> : null}{stores.length > 0 ? <Link href="/api/seller/listings/export" download className="inline-flex items-center rounded-full bg-brand-primary px-5 py-3 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]"><LocaleText id="Ekspor listing CSV" en="Export listings CSV" /></Link> : null}</div><div className="mt-4 grid gap-4 md:grid-cols-2">{stores.map((store)=><section key={store.id} className="rounded-2xl border bg-white p-6">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{store.name}</h2><p className="mt-1 text-sm text-gray-500">/{store.slug}</p>{store.store_type === "partner" && store.status === "active" && store.approved_at ? <Link href={`/stores/${store.slug}`} className="mt-2 inline-flex text-xs font-semibold text-sky-700 hover:underline"><LocaleText id="Lihat profil publik →" en="View public profile →" /></Link> : null}</div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">{storeStatusLabels[String(store.status)]??String(store.status)}</span></div>
      <div className="mt-6 flex gap-8"><div><p className="text-xs text-gray-500"><LocaleText id="Produk" en="Listings" /></p><p className="text-2xl font-black">{store.listing_count}</p></div><div><p className="text-xs text-gray-500"><LocaleText id="Pesanan" en="Orders" /></p><p className="text-2xl font-black">{store.order_count}</p></div></div>
    </section>)}{stores.length===0&&<section className="rounded-2xl border bg-white p-8"><h2 className="font-bold"><LocaleText id="Belum ada toko mitra" en="No partner store yet" /></h2><p className="mt-2 text-sm text-gray-500"><LocaleText id="Akses penjual hanya melalui undangan. Hubungi admin EXGARASI untuk mendapatkan undangan." en="Seller access is invitation-only. Contact EXGARASI admin to receive an invitation." /></p></section>}</div>
    {stores.length>0&&<section id="seller-store-profile" className="scroll-mt-24"><StoreProfileManager stores={stores.map((store)=>({
      id:String(store.id), name:String(store.name), slug:String(store.slug), status:String(store.status),
      storeType:String(store.store_type), approvedAt:store.approved_at ? String(store.approved_at) : null,
      description:store.description ? String(store.description) : "",
      supportPhone:store.support_phone ? String(store.support_phone) : "",
      photoUrl:resolvePublicImageUrl(store.logo_object_key ? String(store.logo_object_key) : null),
      canManageProfile:Boolean(store.can_manage_profile),
    }))}/></section>}
    {stores.length>0&&<section id="seller-verification" className="scroll-mt-24"><SellerVerificationForm stores={stores.map((store)=>({id:String(store.id),name:String(store.name),status:String(store.status)}))}/></section>}
    {stores.length>0&&<section id="seller-bulk-import" className="scroll-mt-24"><SellerBulkCsv stores={stores.map((store)=>({id:String(store.id),name:String(store.name),status:String(store.status)}))} categories={catalogCategories.map((category)=>({id:String(category.id),name:String(category.name)}))}/></section>}
    {stores.some((store)=>store.status==="active")&&inventoryRows.length>0?<section id="seller-inventory-adjustments" className="scroll-mt-24"><SellerInventoryAdjustments rows={inventoryRows}/></section>:null}
  </div><WorkspaceFooter workspace="Seller" /></main>;
}
