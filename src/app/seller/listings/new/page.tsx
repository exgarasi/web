import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { VehicleListingForm } from "./form";
import { SellerWorkspaceNav } from "../../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function NewVehicleListingPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");
  const stores = await withAuthenticatedDb((tx) => tx`
    select s.id, s.name from public.stores s
    where s.status = 'active'
      and (s.owner_user_id = ${user.id}::uuid or exists(
        select 1 from public.store_members sm where sm.store_id=s.id
          and sm.user_id=${user.id}::uuid and sm.member_role in ('owner','manager','catalog')
      ))
    order by s.name
  `);
  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <SellerWorkspaceNav active="products" />
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 lg:py-12">
      <Link href="/seller/dashboard" className="text-xs font-semibold text-[#667085] hover:text-sky-600">← Kembali ke Seller Center</Link>
      <div className="mt-5"><p className="text-[10px] font-bold tracking-[.2em] text-sky-600">EXGARASI / SELLER CENTER</p><h1 className="mt-2 text-3xl font-black tracking-tight">Jual kendaraan</h1><p className="mt-2 text-sm text-gray-500">Isi spesifikasi kendaraan dengan lengkap. Listing akan disimpan sebagai draft dan menunggu moderasi admin.</p></div>
      {stores.length ? <VehicleListingForm stores={stores.map((s)=>({id:String(s.id),name:String(s.name)}))}/> : <section className="mt-8 rounded-2xl border bg-white p-7"><h2 className="font-bold">Toko belum aktif</h2><p className="mt-2 text-sm text-gray-500">Listing kendaraan hanya dapat dibuat oleh toko yang sudah aktif.</p></section>}
    </div>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
