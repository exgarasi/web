import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerWorkspaceNav } from "../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const currency = (amount: bigint, code: string) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: code.trim(),
  maximumFractionDigits: 0,
}).format(amount);

const statusLabel: Record<string, string> = {
  awaiting_fulfillment: "Menunggu diproses",
  processing: "Sedang diproses",
  ready_to_ship: "Siap dikirim",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  refunded: "Dikembalikan",
};

const ledgerTypeLabel: Record<string, string> = {
  sale_credit: "Kredit penjualan",
  commission_debit: "Komisi marketplace",
  refund_debit: "Refund",
  refund_reversal: "Pembalikan refund",
  payout_debit: "Payout",
  payout_reversal: "Pembalikan payout",
  adjustment_credit: "Penyesuaian kredit",
  adjustment_debit: "Penyesuaian debit",
};

const payoutStatusLabel: Record<string, string> = {
  pending: "Menunggu",
  processing: "Diproses",
  paid: "Dibayar",
  failed: "Gagal",
  cancelled: "Dibatalkan",
};

export default async function SellerFinancePage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");

  const rows = await withAuthenticatedDb((tx) => tx`
    select so.id as sub_order_id, so.sub_order_number, so.status::text as status,
      so.subtotal_amount::text as subtotal_amount,
      so.commission_amount::text as commission_amount,
      so.seller_net_amount::text as seller_net_amount, o.order_number,
      o.currency, o.placed_at, s.name as store_name
    from public.sub_orders so
    join public.orders o on o.id=so.order_id
    join public.stores s on s.id=so.store_id
    left join public.store_members sm
      on sm.store_id=s.id and sm.user_id=${user.id}::uuid
    where s.owner_user_id=${user.id}::uuid
      or sm.member_role in ('owner','manager','finance')
    order by o.placed_at desc, so.created_at desc
    limit 100
  `);

  const financeRecords = await withAuthenticatedDb(async (tx) => {
    const ledger = await tx`
      select le.id, le.entry_type::text as entry_type, le.amount::text as amount,
        le.currency, le.reference_type, le.description, le.created_at,
        so.sub_order_number, s.name as store_name
      from public.ledger_entries le
      join public.stores s on s.id=le.store_id
      left join public.store_members sm
        on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      left join public.sub_orders so on so.id=le.sub_order_id
      where s.owner_user_id=${user.id}::uuid
        or sm.member_role in ('owner','manager','finance')
      order by le.created_at desc
      limit 100
    `;
    const payouts = await tx`
      select p.id, p.amount::text as amount, p.currency, p.status,
        p.requested_at, p.processed_at, s.name as store_name
      from public.payouts p
      join public.stores s on s.id=p.store_id
      left join public.store_members sm
        on sm.store_id=s.id and sm.user_id=${user.id}::uuid
      where s.owner_user_id=${user.id}::uuid
        or sm.member_role in ('owner','manager','finance')
      order by p.requested_at desc
      limit 100
    `;
    return { ledger, payouts };
  });

  const totals = new Map<string, { completedAmount: bigint; completedCommission: bigint; completedNet: bigint; completedCount: number; orderCount: number }>();
  for (const row of rows) {
    const code = String(row.currency).trim();
    const current = totals.get(code) ?? { completedAmount: BigInt(0), completedCommission: BigInt(0), completedNet: BigInt(0), completedCount: 0, orderCount: 0 };
    current.orderCount += 1;
    if (String(row.status) === "completed") {
      current.completedAmount += BigInt(String(row.subtotal_amount));
      current.completedCommission += BigInt(String(row.commission_amount));
      current.completedNet += BigInt(String(row.seller_net_amount));
      current.completedCount += 1;
    }
    totals.set(code, current);
  }

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <SellerWorkspaceNav active="finance" />
    <section className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/seller/orders" className="text-xs font-semibold text-sky-700 hover:underline">← Kembali ke pesanan</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">Seller Center / Keuangan</p>
      <h1 className="mt-2 text-3xl font-black">Laporan penjualan</h1>
      <p className="mt-2 text-sm text-gray-500">Ringkasan dihitung dari maksimal 100 sub-order terbaru. Setiap sub-order toko ditampilkan dan dihitung terpisah.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {[...totals.entries()].map(([code, total]) => <article key={code} className="rounded-2xl border border-gray-200 bg-white p-6">
          <p className="text-xs text-gray-500">Subtotal produk pada sub-order selesai · {code}</p>
          <p className="mt-2 text-2xl font-black">{currency(total.completedAmount, code)}</p>
          <p className="mt-2 text-xs text-gray-500">{total.completedCount} sub-order dikonfirmasi selesai dari {total.orderCount} sub-order tercatat.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 text-xs">
            <div><dt className="text-gray-500">Komisi snapshot</dt><dd className="mt-1 font-semibold">{currency(total.completedCommission, code)}</dd></div>
            <div><dt className="text-gray-500">Net snapshot sebelum biaya gateway</dt><dd className="mt-1 font-semibold">{currency(total.completedNet, code)}</dd></div>
          </dl>
        </article>)}
        {totals.size === 0 && <article className="rounded-2xl border border-gray-200 bg-white p-6">
          <p className="text-xs text-gray-500">Nilai produk pada pesanan selesai</p>
          <p className="mt-2 text-sm text-gray-500">Belum ada sub-order untuk toko yang Anda kelola.</p>
        </article>}
      </div>

      <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-labelledby="finance-integration-title">
        <h2 id="finance-integration-title" className="font-bold text-amber-950">Saldo dan proses settlement belum tersedia</h2>
        <p className="mt-2 text-sm leading-6 text-amber-900">Komisi dan net seller di bawah adalah snapshot checkout per sub-order; nilai net belum mengurangi biaya gateway dan bukan saldo yang dapat dicairkan. Riwayat ledger dan status payout di bawah hanya menampilkan catatan yang benar-benar sudah tersimpan. Backend belum menyediakan saldo tersedia/tertahan atau operasi permintaan payout.</p>
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold">Riwayat transaksi ledger</h2>
          <p className="mt-1 text-xs text-gray-500">Catatan finansial tersimpan terbaru untuk toko yang Anda miliki atau kelola; riwayat maksimal 100 catatan.</p>
        </div>
        {financeRecords.ledger.length === 0 ? <p className="px-6 py-10 text-center text-sm text-gray-500">Belum ada catatan ledger untuk toko Anda.</p> : <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-5 py-3">Tanggal</th><th className="px-5 py-3">Jenis</th><th className="px-5 py-3">Sub-order</th><th className="px-5 py-3">Toko</th><th className="px-5 py-3">Keterangan</th><th className="px-5 py-3 text-right">Nominal catatan</th></tr></thead>
            <tbody>{financeRecords.ledger.map((entry) => <tr key={String(entry.id)} className="border-t border-gray-100">
              <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500">{new Date(String(entry.created_at)).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="px-5 py-4 font-semibold">{ledgerTypeLabel[String(entry.entry_type)] ?? String(entry.entry_type)}</td>
              <td className="px-5 py-4 text-gray-600">{entry.sub_order_number == null ? "—" : String(entry.sub_order_number)}</td>
              <td className="px-5 py-4 text-gray-600">{String(entry.store_name)}</td>
              <td className="px-5 py-4 text-gray-600">{entry.description == null ? String(entry.reference_type) : String(entry.description)}</td>
              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{currency(BigInt(String(entry.amount)), String(entry.currency))}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold">Status payout</h2>
          <p className="mt-1 text-xs text-gray-500">Status berasal dari catatan payout yang tersimpan; Seller Center belum mengirim permintaan payout.</p>
        </div>
        {financeRecords.payouts.length === 0 ? <p className="px-6 py-10 text-center text-sm text-gray-500">Belum ada catatan payout untuk toko Anda.</p> : <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-5 py-3">Diminta</th><th className="px-5 py-3">Toko</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Diproses</th><th className="px-5 py-3 text-right">Nominal payout</th></tr></thead>
            <tbody>{financeRecords.payouts.map((payout) => <tr key={String(payout.id)} className="border-t border-gray-100">
              <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500">{new Date(String(payout.requested_at)).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="px-5 py-4 text-gray-600">{String(payout.store_name)}</td>
              <td className="px-5 py-4"><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold">{payoutStatusLabel[String(payout.status)] ?? String(payout.status)}</span></td>
              <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500">{payout.processed_at == null ? "—" : new Date(String(payout.processed_at)).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{currency(BigInt(String(payout.amount)), String(payout.currency))}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold">Riwayat penjualan per sub-order</h2>
          <p className="mt-1 text-xs text-gray-500">Maksimal 100 sub-order terbaru dari toko yang Anda miliki atau kelola.</p>
        </div>
        {rows.length === 0 ? <p className="px-6 py-12 text-center text-sm text-gray-500">Riwayat penjualan akan tampil setelah toko menerima pesanan.</p> : <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-5 py-3">Tanggal</th><th className="px-5 py-3">Sub-order</th><th className="px-5 py-3">Pesanan</th><th className="px-5 py-3">Toko</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Subtotal</th><th className="px-5 py-3 text-right">Komisi snapshot</th><th className="px-5 py-3 text-right">Net snapshot</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={String(row.sub_order_id)} className="border-t border-gray-100">
              <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500">{new Date(String(row.placed_at)).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="px-5 py-4 font-semibold">{String(row.sub_order_number)}</td>
              <td className="px-5 py-4 text-gray-600">{String(row.order_number)}</td>
              <td className="px-5 py-4 text-gray-600">{String(row.store_name)}</td>
              <td className="px-5 py-4"><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold">{statusLabel[String(row.status)] ?? String(row.status)}</span></td>
              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{currency(BigInt(String(row.subtotal_amount)), String(row.currency))}</td>
              <td className="whitespace-nowrap px-5 py-4 text-right">{currency(BigInt(String(row.commission_amount)), String(row.currency))}</td>
              <td className="whitespace-nowrap px-5 py-4 text-right">{currency(BigInt(String(row.seller_net_amount)), String(row.currency))}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </section>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
