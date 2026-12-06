import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerVerificationForm } from "./verification-form";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { StoreProfileManager } from "./store-profile-manager";
import { SellerBulkCsv } from "./bulk-csv";
import { resolvePublicImageUrl } from "@/lib/image-url";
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

  const stores = await withAuthenticatedDb((tx) => tx`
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
  `);
  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]"><AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" /><div className="mx-auto max-w-6xl px-6 py-10">
    <p className="text-xs font-bold tracking-[.25em] text-sky-600"><LocaleText id="PUSAT MITRA" en="SELLER CENTER" /></p><h1 className="mt-2 text-3xl font-black"><LocaleText id="Dasbor penjual" en="Seller dashboard" /></h1><p className="mt-2 text-sm text-gray-500"><LocaleText id="Selamat datang" en="Welcome" />, {user.full_name}</p>
    <div className="mt-6 flex flex-wrap gap-3">{stores.some((store)=>store.status==="active") ? <Link href="/seller/listings/new" className="inline-flex items-center rounded-full bg-[#111318] px-5 py-3 text-xs font-bold text-white hover:bg-[#168cf0]"><LocaleText id="+ Tambah listing kendaraan" en="+ Add vehicle listing" /></Link> : null}{stores.length > 0 ? <Link href="/api/seller/listings/export" download className="inline-flex items-center rounded-full border border-gray-300 bg-white px-5 py-3 text-xs font-bold text-gray-700 hover:border-[#168cf0] hover:text-[#168cf0]"><LocaleText id="Ekspor listing CSV" en="Export listings CSV" /></Link> : null}</div><div className="mt-4 grid gap-4 md:grid-cols-2">{stores.map((store)=><section key={store.id} className="rounded-2xl border bg-white p-6">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{store.name}</h2><p className="mt-1 text-sm text-gray-500">/{store.slug}</p>{store.store_type === "partner" && store.status === "active" && store.approved_at ? <Link href={`/stores/${store.slug}`} className="mt-2 inline-flex text-xs font-semibold text-sky-700 hover:underline"><LocaleText id="Lihat profil publik →" en="View public profile →" /></Link> : null}</div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">{store.status}</span></div>
      <div className="mt-6 flex gap-8"><div><p className="text-xs text-gray-500"><LocaleText id="Produk" en="Listings" /></p><p className="text-2xl font-black">{store.listing_count}</p></div><div><p className="text-xs text-gray-500"><LocaleText id="Pesanan" en="Orders" /></p><p className="text-2xl font-black">{store.order_count}</p></div></div>
    </section>)}{stores.length===0&&<section className="rounded-2xl border bg-white p-8"><h2 className="font-bold"><LocaleText id="Belum ada toko mitra" en="No partner store yet" /></h2><p className="mt-2 text-sm text-gray-500"><LocaleText id="Akses penjual hanya melalui undangan. Hubungi admin EXGARASI untuk mendapatkan undangan." en="Seller access is invitation-only. Contact EXGARASI admin to receive an invitation." /></p></section>}</div>
    {stores.length>0&&<StoreProfileManager stores={stores.map((store)=>({
      id:String(store.id), name:String(store.name), slug:String(store.slug), status:String(store.status),
      storeType:String(store.store_type), approvedAt:store.approved_at ? String(store.approved_at) : null,
      description:store.description ? String(store.description) : "",
      supportPhone:store.support_phone ? String(store.support_phone) : "",
      photoUrl:resolvePublicImageUrl(store.logo_object_key ? String(store.logo_object_key) : null),
      canManageProfile:Boolean(store.can_manage_profile),
    }))}/>}
    {stores.length>0&&<SellerVerificationForm stores={stores.map((store)=>({id:String(store.id),name:String(store.name),status:String(store.status)}))}/>}
    {stores.length>0&&<SellerBulkCsv stores={stores.map((store)=>({id:String(store.id),name:String(store.name),status:String(store.status)}))}/>}
  </div><WorkspaceFooter workspace="Seller" /></main>;
}



