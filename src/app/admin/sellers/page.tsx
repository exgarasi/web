import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { SellerStatus } from "./seller-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminSellersPage() {
  const access = await getAdminAccess("sellers.read");
  if (!access) redirect("/");
  const sellers = await withAuthenticatedDb((tx) => tx`
    select s.id,s.name,s.slug,s.status::text as status,s.commission_rate_bps,s.created_at,u.full_name as owner_name,u.email as owner_email,
      (select sv.status from public.seller_verifications sv where sv.store_id=s.id order by sv.submitted_at desc limit 1) as verification_status,
      (select count(*)::int from public.listings l where l.store_id=s.id) as listing_count
    from public.stores s join public.users u on u.id=s.owner_user_id where s.store_type='partner' order by s.created_at desc limit 300
  `);
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">PEOPLE / SELLERS</p><h1 className="mt-2 text-3xl font-black">Seller management</h1><p className="mt-2 text-sm text-gray-600">Profil toko, status, listing, komisi, dan status verifikasi.</p><p className="mt-3 text-sm"><Link className="font-semibold text-sky-700 underline" href="/admin/seller-verifications">Buka antrean verifikasi seller</Link></p><p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">Suspend seller memerlukan fungsi database terotorisasi; update langsung ke status toko dicabut di migration 0015. Permintaan integrasi dicatat di dokumen bersama.</p><div className="mt-6 space-y-3">{sellers.map((seller) => <article key={String(seller.id)} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5"><div><h2 className="font-bold">{String(seller.name)}</h2><p className="mt-1 text-xs text-gray-500">{String(seller.owner_name)} · {String(seller.owner_email)}</p><p className="mt-2 text-xs text-gray-500">Status {String(seller.status)} · Verifikasi {String(seller.verification_status ?? "belum diajukan")} · {Number(seller.listing_count)} listing</p><p className="mt-1 text-xs text-gray-500">Komisi {(seller.commission_rate_bps == null ? "mengikuti aturan kategori/global" : `${(Number(seller.commission_rate_bps) / 100).toLocaleString("id-ID")}% · override seller`)}</p></div><SellerStatus status={String(seller.status)}/></article>)}{!sellers.length && <div className="rounded-xl border bg-white p-10 text-center text-sm text-gray-500">Belum ada seller partner.</div>}</div></section></main>;
}
