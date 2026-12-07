import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { canReadAdminSales, parseAdminSalesDateRange } from "@/lib/admin-sales-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = { from?: string | string[]; to?: string | string[] };

const money = (value: unknown) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0,
}).format(Number(value ?? 0));

export default async function AdminSalesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await getAdminAccess("finance.read");
  if (!access) redirect("/");
  const params = await searchParams;
  const { range, error } = parseAdminSalesDateRange(params.from, params.to);
  const platformAdmin = canReadAdminSales(access.roles);

  const report = platformAdmin ? await withAuthenticatedDb(async (tx) => {
    const [summaryRows, dailyRows] = await Promise.all([
      tx`
        select count(*)::int as order_count,
          coalesce(sum(o.total_amount), 0)::text as gross_amount,
          coalesce(sum(coalesce(commission.amount, 0)), 0)::text as commission_amount
        from public.orders o
        left join lateral (
          select sum(so.commission_amount) as amount
          from public.sub_orders so where so.order_id = o.id
        ) commission on true
        where o.currency = 'IDR'
          and o.status::text in ('paid', 'processing', 'partially_shipped', 'shipped', 'completed')
          and o.placed_at >= ${range.from}::date
          and o.placed_at < (${range.to}::date + interval '1 day')
      `,
      tx`
        select o.placed_at::date::text as sales_date,
          count(*)::int as order_count,
          coalesce(sum(o.total_amount), 0)::text as gross_amount,
          coalesce(sum(coalesce(commission.amount, 0)), 0)::text as commission_amount
        from public.orders o
        left join lateral (
          select sum(so.commission_amount) as amount
          from public.sub_orders so where so.order_id = o.id
        ) commission on true
        where o.currency = 'IDR'
          and o.status::text in ('paid', 'processing', 'partially_shipped', 'shipped', 'completed')
          and o.placed_at >= ${range.from}::date
          and o.placed_at < (${range.to}::date + interval '1 day')
        group by o.placed_at::date
        order by sales_date desc
      `,
    ]);
    return { summary: summaryRows[0], daily: dailyRows };
  }) : null;

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">SALES / MARKETPLACE</p>
      <h1 className="mt-2 text-3xl font-black">Ringkasan penjualan</h1>
      <p className="mt-2 text-sm text-gray-600">Nilai bruto dihitung dari total order IDR berstatus dibayar atau dipenuhi. Refund, biaya, pajak, dan laba bersih tidak dihitung.</p>

      {!platformAdmin ? <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Role Finance memiliki izin menu penjualan, tetapi pembacaan agregat lintas marketplace memerlukan kebijakan RLS/grant yang belum tersedia. Data tidak ditampilkan.</p> : <>
        <form method="get" className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4">
          <label className="grid gap-1 text-xs font-semibold text-gray-600">Dari tanggal<input required type="date" name="from" value={range.from} className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" /></label>
          <label className="grid gap-1 text-xs font-semibold text-gray-600">Sampai tanggal<input required type="date" name="to" value={range.to} className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" /></label>
          <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Terapkan</button>
          <span className="text-xs text-gray-500">Maksimal 366 hari.</span>
        </form>
        {error ? <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} Rentang aman ditampilkan.</p> : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[["Pesanan dibayar / dipenuhi", report?.summary.order_count], ["Nilai bruto order (IDR)", money(report?.summary.gross_amount)], ["Snapshot komisi (IDR)", money(report?.summary.commission_amount)]].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-gray-200 bg-white p-5"><p className="text-xs font-semibold text-gray-500">{String(label)}</p><p className="mt-2 text-xl font-black tabular-nums">{typeof value === "string" ? value : Number(value ?? 0).toLocaleString("id-ID")}</p></article>)}
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4"><h2 className="font-bold">Rincian harian</h2><p className="mt-1 text-xs text-gray-500">Periode {range.from} sampai {range.to}. Nilai komisi merupakan snapshot pada sub-order.</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-4 py-3">Tanggal order</th><th className="px-4 py-3 text-right">Order</th><th className="px-4 py-3 text-right">Nilai bruto</th><th className="px-4 py-3 text-right">Komisi snapshot</th></tr></thead><tbody className="divide-y divide-gray-100">
            {report?.daily.map((row) => <tr key={String(row.sales_date)}><td className="px-4 py-3">{new Date(`${String(row.sales_date)}T00:00:00`).toLocaleDateString("id-ID")}</td><td className="px-4 py-3 text-right tabular-nums">{Number(row.order_count).toLocaleString("id-ID")}</td><td className="px-4 py-3 text-right tabular-nums">{money(row.gross_amount)}</td><td className="px-4 py-3 text-right tabular-nums">{money(row.commission_amount)}</td></tr>)}
            {!report?.daily.length ? <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-500">Tidak ada pesanan pada periode ini.</td></tr> : null}
          </tbody></table></div>
        </section>
        <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-4 text-xs text-sky-900">Laporan operasional ini bukan laporan akuntansi, rekonsiliasi settlement, faktur pajak, atau laba rugi.</p>
      </>}
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
