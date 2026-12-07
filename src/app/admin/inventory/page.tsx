import { redirect } from "next/navigation";
import Link from "next/link";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { canReadAdminInventory } from "@/lib/admin-inventory-access";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = { q?: string | string[]; stock?: string | string[] };

export default async function AdminInventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await getAdminAccess("catalog.read");
  if (!access || !canReadAdminInventory(access.roles)) redirect("/admin/dashboard");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const stock = params.stock === "in_stock" || params.stock === "out_of_stock" ? params.stock : "";
  const searchPattern = search ? `%${search}%` : null;

  const { summary, listings, movements } = await withAuthenticatedDb(async (tx) => {
    const [summaryRows, inventoryRows, movementRows] = await Promise.all([
      tx`
        select count(*)::int as listing_count,
          count(*) filter (where i.listing_id is null)::int as missing_inventory_count,
          count(*) filter (where i.listing_id is not null and coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0) <= 0)::int as out_of_stock_count,
          coalesce(sum(i.physical_stock), 0)::bigint as physical_units,
          coalesce(sum(i.reserved_stock), 0)::bigint as reserved_units,
          coalesce(sum(coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)), 0)::bigint as available_units
        from public.listings l
        left join public.inventories i on i.listing_id = l.id
      `,
      tx`
        select l.id, s.name as store_name, l.seller_sku,
          coalesce(l.title_override, p.title) as title, l.status::text as listing_status,
          i.physical_stock, i.reserved_stock,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as available_stock,
          i.updated_at
        from public.inventories i
        join public.listings l on l.id = i.listing_id
        join public.products p on p.id = l.product_id
        join public.stores s on s.id = l.store_id
        where (${searchPattern}::text is null
          or coalesce(l.title_override, p.title) ilike ${searchPattern}::text
          or l.seller_sku ilike ${searchPattern}::text
          or s.name ilike ${searchPattern}::text)
          and (${stock !== "out_of_stock"} or coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0) <= 0)
          and (${stock !== "in_stock"} or coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0) > 0)
        order by i.updated_at desc, l.seller_sku
        limit 100
      `,
      tx`
        select m.id, m.movement_type::text as movement_type, m.quantity,
          m.reference_type, m.note, m.created_at, l.seller_sku, s.name as store_name
        from public.stock_movements m
        join public.listings l on l.id = m.listing_id
        join public.stores s on s.id = l.store_id
        order by m.created_at desc
        limit 50
      `,
    ]);
    return { summary: summaryRows[0], listings: inventoryRows, movements: movementRows };
  });

  const number = (value: unknown) => Number(value ?? 0).toLocaleString("id-ID");

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">OPERATIONS / INVENTORY</p>
      <h1 className="mt-2 text-3xl font-black">Inventaris marketplace</h1>
      <p className="mt-2 text-sm text-gray-500">Pantau stok fisik, dipesan, tersedia, dan mutasi terbaru. Halaman ini hanya-baca.</p>

      <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Listing", summary.listing_count],
          ["Unit fisik", summary.physical_units],
          ["Unit dipesan", summary.reserved_units],
          ["Unit tersedia", summary.available_units],
        ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-semibold text-gray-500">{String(label)}</p>
          <p className="mt-2 text-2xl font-black">{number(value)}</p>
        </article>)}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <article className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-semibold text-amber-900">Listing tanpa record inventaris</p>
          <p className="mt-1 text-xl font-black text-amber-950">{number(summary.missing_inventory_count)}</p>
        </article>
        <article className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-xs font-semibold text-rose-900">Listing dengan stok tersedia nol atau kurang</p>
          <p className="mt-1 text-xl font-black text-rose-950">{number(summary.out_of_stock_count)}</p>
        </article>
      </div>

      <form method="get" className="mt-7 grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="inventory-search">Cari nama produk, SKU, atau toko
          <input id="inventory-search" name="q" type="search" maxLength={80} defaultValue={search} placeholder="Nama produk, SKU, atau toko" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="inventory-stock">Ketersediaan stok
          <select id="inventory-stock" name="stock" defaultValue={stock} className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><option value="">Semua stok</option><option value="in_stock">Tersedia</option><option value="out_of_stock">Habis</option></select>
        </label>
        <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Terapkan filter</button>
        <Link href="/admin/inventory" className="rounded-lg border border-[#001424] bg-[#001424] px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Reset</Link>
      </form>
      <p className="mt-3 text-xs text-gray-500">{search || stock ? `Hasil: ${listings.length} · ` : ""}Menampilkan maksimal 100 stok listing terbaru yang cocok. Ringkasan di atas tetap menghitung seluruh marketplace. Mutasi stok tidak dipengaruhi filter.</p>

      <section className="mt-7 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4"><h2 className="font-bold">Stok per listing</h2><p className="mt-1 text-xs text-gray-500">Maksimal 100 listing dengan inventaris, diurutkan dari pembaruan terakhir.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-xs">
            <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Produk / SKU</th><th className="px-4 py-3">Toko</th><th className="px-4 py-3">Status listing</th><th className="px-4 py-3 text-right">Fisik</th><th className="px-4 py-3 text-right">Dipesan</th><th className="px-4 py-3 text-right">Tersedia</th><th className="px-4 py-3">Diperbarui</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {listings.map((row) => <tr key={String(row.id)}>
                <td className="px-4 py-3"><p className="font-semibold text-gray-900">{String(row.title)}</p><p className="mt-1 text-[10px] text-gray-500">{String(row.seller_sku)}</p></td>
                <td className="px-4 py-3">{String(row.store_name)}</td><td className="px-4 py-3">{String(row.listing_status)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{number(row.physical_stock)}</td><td className="px-4 py-3 text-right tabular-nums">{number(row.reserved_stock)}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{number(row.available_stock)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-500">{new Date(String(row.updated_at)).toLocaleString("id-ID")}</td>
              </tr>)}
              {!listings.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-gray-500">{search || stock ? "Tidak ada stok listing yang cocok dengan filter ini." : "Belum ada record inventaris."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4"><h2 className="font-bold">Mutasi stok terbaru</h2><p className="mt-1 text-xs text-gray-500">50 catatan terakhir dari jurnal mutasi yang tersedia.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Waktu</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Toko</th><th className="px-4 py-3">Jenis</th><th className="px-4 py-3 text-right">Jumlah</th><th className="px-4 py-3">Catatan</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {movements.map((row) => <tr key={String(row.id)}>
                <td className="whitespace-nowrap px-4 py-3 text-gray-500">{new Date(String(row.created_at)).toLocaleString("id-ID")}</td><td className="px-4 py-3 font-semibold">{String(row.seller_sku)}</td>
                <td className="px-4 py-3">{String(row.store_name)}</td><td className="px-4 py-3">{String(row.movement_type)}{row.reference_type ? ` · ${String(row.reference_type)}` : ""}</td>
                <td className="px-4 py-3 text-right tabular-nums">{number(row.quantity)}</td><td className="max-w-sm px-4 py-3 text-gray-500">{row.note ? String(row.note) : "—"}</td>
              </tr>)}
              {!movements.length && <tr><td colSpan={6} className="px-5 py-12 text-center text-gray-500">Belum ada mutasi stok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}

