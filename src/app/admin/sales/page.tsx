import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminSalesPage() {
  const access = await getAdminAccess("orders.read");
  if (!access) redirect("/admin/dashboard");
  const rows = await withAuthenticatedDb(tx => tx`
    select o.id, o.order_number, o.status::text as status, o.total_amount,
      o.currency, o.placed_at, u.full_name as buyer_name,
      coalesce((select count(*)::int from public.sub_orders so where so.order_id=o.id),0) as seller_orders
    from public.orders o join public.users u on u.id=o.buyer_user_id
    where o.status in ('paid','processing','partially_shipped','shipped','completed')
    order by o.placed_at desc limit 500
  `);
  const count = rows.length;
  const currencyTotals = new Map<string, number>();
  for (const row of rows) { const currency = String(row.currency).trim(); currencyTotals.set(currency, (currencyTotals.get(currency) ?? 0) + Number(row.total_amount)); }
  const totalsLabel = [...currencyTotals.entries()].map(([currency, amount]) => new Intl.NumberFormat("id-ID",{style:"currency",currency,maximumFractionDigits:0}).format(amount)).join(" · ") || "—";
  return <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/admin/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Dashboard Admin</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">REPORTS / SALES</p>
      <h1 className="mt-2 text-3xl font-black">Penjualan</h1>
      <p className="mt-2 text-sm text-gray-500">Ringkasan nilai pesanan yang sudah dibayar dan masih dalam pemenuhan atau telah selesai. Bukan laporan akuntansi payout.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Pesanan terbayar / diproses</p><p className="mt-2 text-2xl font-black">{count.toLocaleString("id-ID")}</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Nilai bruto tercatat</p><p className="mt-2 text-2xl font-black">{currencies.length===1 ? new Intl.NumberFormat("id-ID",{style:"currency",currency:currencies[0],maximumFractionDigits:0}).format(gross) : gross.toLocaleString("id-ID")}</p><p className="mt-1 text-[11px] text-gray-400">{currencies.length===1?currencies[0]:"Gabungan mata uang — lihat rincian"}</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-xs text-gray-500">Status yang dihitung</p><p className="mt-2 text-sm font-bold">Paid · Processing · Shipped · Completed</p></div>
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-white">
        <table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Nomor pesanan</th><th className="p-4">Pembeli</th><th className="p-4">Tanggal</th><th className="p-4">Status</th><th className="p-4 text-right">Seller order</th><th className="p-4 text-right">Nilai</th></tr></thead>
          <tbody>{rows.map(r=><tr key={String(r.id)} className="border-t"><td className="p-4 font-semibold">{String(r.order_number)}</td><td className="p-4">{String(r.buyer_name)}</td><td className="p-4 text-xs text-gray-500">{new Date(String(r.placed_at)).toLocaleDateString("id-ID")}</td><td className="p-4">{String(r.status)}</td><td className="p-4 text-right">{Number(r.seller_orders)}</td><td className="p-4 text-right font-semibold">{new Intl.NumberFormat("id-ID",{style:"currency",currency:String(r.currency).trim(),maximumFractionDigits:0}).format(Number(r.total_amount))}</td></tr>)}</tbody>
        </table>
        {rows.length===0 && <p className="p-10 text-center text-sm text-gray-500">Belum ada transaksi pada status yang dihitung.</p>}
      </div>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
