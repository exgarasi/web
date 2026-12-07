import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { SellerStatus } from "./seller-status";
import { parseAdminSellerFilters } from "@/lib/admin-dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = { q?: string | string[]; status?: string | string[] };

export default async function AdminSellersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await getAdminAccess("sellers.read");
  if (!access) redirect("/");
  const canViewSellerContacts = access.roles.some((role) => role === "admin" || role === "super_admin");
  const filters = parseAdminSellerFilters(await searchParams);
  const searchPattern = filters.search ? `%${filters.search}%` : null;
  const sellers = await withAuthenticatedDb((tx) => tx`
    select s.id,s.name,s.slug,s.status::text as status,s.commission_rate_bps,s.created_at,u.full_name as owner_name,u.email as owner_email,
      (select sv.status from public.seller_verifications sv where sv.store_id=s.id order by sv.submitted_at desc limit 1) as verification_status,
      (select count(*)::int from public.listings l where l.store_id=s.id) as listing_count
    from public.stores s left join public.users u on ${canViewSellerContacts} and u.id=s.owner_user_id
    where s.store_type='partner'
      and (${filters.status || null}::text is null or s.status::text=${filters.status || null}::text)
      and (${searchPattern}::text is null or s.name ilike ${searchPattern}::text or s.slug ilike ${searchPattern}::text
        or (${canViewSellerContacts} and (u.full_name ilike ${searchPattern}::text or u.email ilike ${searchPattern}::text)))
    order by s.created_at desc limit 300
  `);
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">PEOPLE / SELLERS</p><h1 className="mt-2 text-3xl font-black">Seller management</h1><p className="mt-2 text-sm text-gray-600">Profil toko, status, listing, komisi, dan status verifikasi.</p><p className="mt-3 text-sm"><Link className="font-semibold text-sky-700 underline" href="/admin/seller-verifications">Buka antrean verifikasi seller</Link></p><p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">Suspend seller memerlukan fungsi database terotorisasi; update langsung ke status toko dicabut di migration 0015. Permintaan integrasi dicatat di dokumen bersama.</p>
    <form method="get" className="mt-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto_auto] sm:items-end">
      <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="seller-search">Cari toko{canViewSellerContacts ? " atau kontak pemilik" : " berdasarkan nama atau slug"}<input id="seller-search" name="q" type="search" maxLength={80} defaultValue={filters.search} placeholder="Nama toko atau slug" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" /></label>
      <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="seller-status">Status toko<select id="seller-status" name="status" defaultValue={filters.status} className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><option value="">Semua status</option>{[["invited","Diundang"],["pending_review","Menunggu review"],["active","Aktif"],["suspended","Ditangguhkan"],["closed","Ditutup"]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Terapkan filter</button><Link href="/admin/sellers" className="rounded-lg border border-[#001424] bg-[#001424] px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Reset</Link>
    </form>
    <p className="mt-3 text-xs text-gray-500">{filters.search || filters.status ? `Hasil: ${sellers.length} · ` : ""}Menampilkan maksimal 300 seller terbaru yang cocok.</p>
    <div className="mt-6 space-y-3">{sellers.map((seller) => <article key={String(seller.id)} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5"><div><h2 className="font-bold">{String(seller.name)}</h2>{canViewSellerContacts ? <p className="mt-1 text-xs text-gray-500">{String(seller.owner_name)} · {String(seller.owner_email)}</p> : <p className="mt-1 text-xs text-gray-500">Kontak pemilik hanya ditampilkan untuk Admin dan Super Admin.</p>}<p className="mt-2 text-xs text-gray-500">Status {String(seller.status)} · Verifikasi {String(seller.verification_status ?? "belum diajukan")} · {Number(seller.listing_count)} listing</p><p className="mt-1 text-xs text-gray-500">Komisi {(seller.commission_rate_bps == null ? "mengikuti aturan kategori/global" : `${(Number(seller.commission_rate_bps) / 100).toLocaleString("id-ID")}% · override seller`)}</p></div><SellerStatus status={String(seller.status)}/></article>)}{!sellers.length && <div className="rounded-xl border bg-white p-10 text-center text-sm text-gray-500">{filters.search || filters.status ? "Tidak ada seller yang cocok dengan filter ini." : "Belum ada seller partner."}</div>}</div></section></main>;
}

