import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { canReadAdminOrderDetails } from "@/lib/admin-order-access";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const number = (value: unknown) => Number(value ?? 0).toLocaleString("id-ID");
const currency = (amount: unknown, code: unknown) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: String(code).trim(),
  maximumFractionDigits: 0,
}).format(Number(amount));

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const access = await getAdminAccess("orders.read");
  if (!access || !canReadAdminOrderDetails(access.roles)) redirect("/");

  const { orderId } = await params;
  if (!uuidPattern.test(orderId)) notFound();

  const orderData = await withAuthenticatedDb(async (tx) => {
    const orderRows = await tx`
      select o.id, o.order_number, o.status::text as status,
        o.subtotal_amount, o.discount_amount, o.shipping_amount, o.total_amount,
        o.currency, o.placed_at, u.full_name as buyer_name, u.email as buyer_email
      from public.orders o
      join public.users u on u.id=o.buyer_user_id
      where o.id=${orderId}::uuid
      limit 1
    `;
    if (!orderRows.length) return null;

    const [items, payments, fulfillment, refunds, disputes] = await Promise.all([
      tx`
        select oi.id, so.sub_order_number, so.status::text as sub_order_status,
          s.name as seller_name, oi.seller_sku_snapshot, oi.product_title_snapshot,
          oi.condition_snapshot::text as condition, oi.unit_price_amount,
          oi.quantity, oi.line_total_amount
        from public.order_items oi
        join public.sub_orders so on so.id=oi.sub_order_id
        join public.stores s on s.id=so.store_id
        where so.order_id=${orderId}::uuid
        order by so.created_at, oi.created_at
      `,
      tx`
        select p.id, p.provider, p.provider_payment_id, p.status::text as status,
          p.payment_method, p.amount, p.currency, p.created_at, p.paid_at
        from public.payments p
        where p.order_id=${orderId}::uuid
        order by p.created_at
      `,
      tx`
        select so.sub_order_number, so.status::text as status, s.name as seller_name,
          sh.courier_code, sh.tracking_number
        from public.sub_orders so
        join public.stores s on s.id=so.store_id
        left join lateral (
          select courier_code, tracking_number from public.shipments
          where sub_order_id=so.id order by created_at desc limit 1
        ) sh on true
        where so.order_id=${orderId}::uuid
        order by so.created_at
      `,
      tx`
        select amount, status, reason, created_at
        from public.refunds where order_id=${orderId}::uuid
        order by created_at desc
      `,
      tx`
        select d.sub_order_id, so.sub_order_number, d.status, d.reason,
          d.created_at, d.resolved_at
        from public.disputes d
        join public.sub_orders so on so.id=d.sub_order_id
        where so.order_id=${orderId}::uuid
        order by d.created_at desc
      `,
    ]);
    return { order: orderRows[0], items, payments, fulfillment, refunds, disputes };
  });

  if (!orderData) notFound();
  const order = orderData.order;

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/admin/orders" className="text-xs font-semibold text-sky-700 hover:underline">← Kembali ke pesanan</Link>
      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">OPERATIONS / ORDER DETAIL</p><h1 className="mt-2 text-3xl font-black">{String(order.order_number)}</h1><p className="mt-2 text-sm text-gray-500">{String(order.buyer_name)} · {String(order.buyer_email)}</p><p className="mt-1 text-xs text-gray-500">Dibuat {new Date(String(order.placed_at)).toLocaleString("id-ID")}</p></div>
        <div className="rounded-xl border border-sky-100 bg-white px-5 py-4 text-right"><p className="text-xs font-semibold uppercase text-gray-500">{String(order.status)}</p><p className="mt-2 text-xl font-black">{currency(order.total_amount, order.currency)}</p></div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[["Subtotal produk", order.subtotal_amount], ["Diskon", order.discount_amount], ["Pengiriman", order.shipping_amount], ["Total order", order.total_amount]].map(([label, amount]) => <article key={String(label)} className="rounded-xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">{String(label)}</p><p className="mt-2 font-bold">{currency(amount, order.currency)}</p></article>)}
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4"><h2 className="font-bold">Barang pada order</h2><p className="mt-1 text-xs text-gray-500">Menggunakan snapshot SKU, judul, kondisi, dan harga saat transaksi.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Produk / SKU snapshot</th><th className="px-4 py-3">Seller / sub-order</th><th className="px-4 py-3">Kondisi</th><th className="px-4 py-3 text-right">Harga unit</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Subtotal</th></tr></thead><tbody className="divide-y divide-gray-100">
          {orderData.items.map((item) => <tr key={String(item.id)}><td className="px-4 py-3"><p className="font-semibold">{String(item.product_title_snapshot)}</p><p className="mt-1 text-[10px] text-gray-500">{String(item.seller_sku_snapshot)}</p></td><td className="px-4 py-3">{String(item.seller_name)}<p className="mt-1 text-[10px] text-gray-500">{String(item.sub_order_number)} · {String(item.sub_order_status)}</p></td><td className="px-4 py-3">{String(item.condition)}</td><td className="px-4 py-3 text-right">{currency(item.unit_price_amount, order.currency)}</td><td className="px-4 py-3 text-right">{number(item.quantity)}</td><td className="px-4 py-3 text-right font-bold">{currency(item.line_total_amount, order.currency)}</td></tr>)}
          {!orderData.items.length && <tr><td colSpan={6} className="px-5 py-10 text-center text-gray-500">Snapshot item tidak tersedia untuk order ini.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="font-bold">Pembayaran</h2><div className="mt-4 space-y-3">{orderData.payments.map((payment) => <article key={String(payment.id)} className="rounded-xl border border-gray-100 p-4 text-xs"><p className="font-semibold">{String(payment.provider)} · {String(payment.status)}</p><p className="mt-1 text-gray-600">{String(payment.payment_method)} · {currency(payment.amount, payment.currency)}</p><p className="mt-1 break-all text-[10px] text-gray-500">ID provider: {String(payment.provider_payment_id ?? "—")}</p><p className="mt-1 text-[10px] text-gray-500">Dibuat {new Date(String(payment.created_at)).toLocaleString("id-ID")}{payment.paid_at ? ` · Dibayar ${new Date(String(payment.paid_at)).toLocaleString("id-ID")}` : ""}</p></article>)}{!orderData.payments.length && <p className="text-sm text-gray-500">Belum ada payment record.</p>}</div></section>
        <section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="font-bold">Pemenuhan Seller</h2><div className="mt-4 space-y-3">{orderData.fulfillment.map((item) => <article key={String(item.sub_order_number)} className="rounded-xl border border-gray-100 p-4 text-xs"><p className="font-semibold">{String(item.seller_name)} · {String(item.sub_order_number)}</p><p className="mt-1 text-gray-600">{String(item.status)}</p>{item.tracking_number ? <p className="mt-1 text-gray-500">{String(item.courier_code ?? "").toUpperCase()} · {String(item.tracking_number)}</p> : <p className="mt-1 text-gray-500">Belum ada nomor tracking.</p>}</article>)}{!orderData.fulfillment.length && <p className="text-sm text-gray-500">Belum ada sub-order.</p>}</div></section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="font-bold">Refund</h2><div className="mt-4 space-y-3">{orderData.refunds.map((refund, index) => <article key={`${String(refund.created_at)}-${index}`} className="rounded-xl border border-gray-100 p-4 text-xs"><p className="font-semibold">{String(refund.status)} · {currency(refund.amount, order.currency)}</p><p className="mt-1 text-gray-600">{String(refund.reason)}</p><p className="mt-1 text-[10px] text-gray-500">{new Date(String(refund.created_at)).toLocaleString("id-ID")}</p></article>)}{!orderData.refunds.length && <p className="text-sm text-gray-500">Belum ada refund record.</p>}</div></section>
        <section className="rounded-2xl border border-gray-200 bg-white p-5"><h2 className="font-bold">Dispute</h2><div className="mt-4 space-y-3">{orderData.disputes.map((dispute, index) => <article key={`${String(dispute.sub_order_id)}-${index}`} className="rounded-xl border border-gray-100 p-4 text-xs"><p className="font-semibold">{String(dispute.sub_order_number)} · {String(dispute.status)}</p><p className="mt-1 text-gray-600">{String(dispute.reason)}</p><p className="mt-1 text-[10px] text-gray-500">Dibuka {new Date(String(dispute.created_at)).toLocaleString("id-ID")}{dispute.resolved_at ? ` · Selesai ${new Date(String(dispute.resolved_at)).toLocaleString("id-ID")}` : ""}</p></article>)}{!orderData.disputes.length && <p className="text-sm text-gray-500">Belum ada dispute record.</p>}</div></section>
      </div>
      <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">Ini adalah tampilan rekaman transaksi dan snapshot barang, bukan invoice pajak atau dokumen penagihan resmi.</p>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
