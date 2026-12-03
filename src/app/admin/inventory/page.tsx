import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/admin/dashboard");
  const rows = await withAuthenticatedDb(tx => tx`
    select l.id, l.seller_sku, coalesce(l.title_override,p.title) as title,
      l.status::text as listing_status, s.name as store_name,
      coalesce(i.physical_stock,0)::int as physical_stock,
      coalesce(i.reserved_stock,0)::int as reserved_stock,
      coalesce(i.available_stock,0)::int as available_stock,
      coalesce(i.updated_at,l.updated_at) as updated_at
    from public.listings l
    join public.products p on p.id=l.product_id
    join public.stores s on s.id=l.store_id
    left join public.inventories i on i.listing_id=l.id
    order by s.name, l.created_at desc
    limit 500
  `);
  const low = rows.filter(r => Number(r.available_stock) <= 3 && String(r.listing_status)==="active").length;
  return <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/admin/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Dashboard Admin</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">OPERATIONS / INVENTORY</p>
      <h1 className="mt-2 text-3xl font-black">Inventaris</h1>
      <p className="mt-2 text-sm text-gray-500">Ringkasan stok listing seluruh toko. Penyesuaian stok tetap dilakukan oleh Seller melalui kewenangan toko.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Total listing</p><p className="mt-2 text-2xl font-black">{rows.length}</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Stok tersedia</p><p className="mt-2 text-2xl font-black">{rows.reduce((n,r)=>n+Number(r.available_stock),0).toLocaleString("id-ID")}</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Stok rendah (≤ 3)</p><p className="mt-2 text-2xl font-black">{low}</p></div>
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-white">
        <table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Produk / SKU</th><th className="p-4">Toko</th><th className="p-4">Status</th><th className="p-4 text-right">Fisik</th><th className="p-4 text-right">Dipesan</th><th className="p-4 text-right">Tersedia</th></tr></thead>
          <tbody>{rows.map(r=><tr key={String(r.id)} className="border-t"><td className="p-4"><p className="font-semibold">{String(r.title)}</p><p className="mt-1 font-mono text-xs text-gray-400">{String(r.seller_sku)}</p></td><td className="p-4">{String(r.store_name)}</td><td className="p-4">{String(r.listing_status)}</td><td className="p-4 text-right tabular-nums">{Number(r.physical_stock)}</td><td className="p-4 text-right tabular-nums">{Number(r.reserved_stock)}</td><td className="p-4 text-right font-bold tabular-nums">{Number(r.available_stock)}</td></tr>)}</tbody>
        </table>
        {rows.length===0 && <p className="p-10 text-center text-sm text-gray-500">Belum ada data inventaris.</p>}
      </div>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
