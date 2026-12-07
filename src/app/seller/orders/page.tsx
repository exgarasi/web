import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { ORDER_HISTORY_PAGE_SIZE, parseOrderHistoryPage, sliceOrderHistoryPage } from "@/lib/order-history";
import { getSellerOrderStatusLabel, parseSellerOrderStatus, SELLER_ORDER_STATUSES } from "@/lib/seller-order-queue";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { SellerFulfillment } from "./seller-fulfillment";
import { SellerWorkspaceNav } from "../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SellerOrdersPage({ searchParams }: { searchParams: Promise<{ page?: string | string[]; status?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");

  const params = await searchParams;
  const page = parseOrderHistoryPage(params.page);
  const status = parseSellerOrderStatus(params.status);
  const rows = await withAuthenticatedDb((tx) => tx`
    select
      so.id as sub_order_id,
      so.sub_order_number,
      so.status,
      so.subtotal_amount,
      o.order_number,
      o.currency,
      o.status as order_status,
      o.placed_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'title', oi.product_title_snapshot,
          'sku', oi.seller_sku_snapshot,
          'quantity', oi.quantity,
          'condition', oi.condition_snapshot::text,
          'unitPriceAmount', oi.unit_price_amount,
          'lineTotalAmount', oi.line_total_amount,
          'imageKey', (
            select li.object_key
            from public.listing_images li
            where li.listing_id = oi.listing_id
            order by li.sort_order asc, li.created_at asc
            limit 1
          )
        ) order by oi.created_at)
        from public.order_items oi where oi.sub_order_id = so.id
      ), '[]'::jsonb) as items,
      sh.courier_code,
      sh.service_name,
      sh.tracking_number,
      sh.status as shipment_status,
      sh.shipped_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'description', te.description,
          'eventTime', te.event_time
        ) order by te.event_time desc)
        from public.tracking_events te where te.shipment_id=sh.id
      ), '[]'::jsonb) as tracking_events
    from public.sub_orders so
    join public.orders o on o.id = so.order_id
    join public.stores s on s.id = so.store_id
    left join public.store_members sm
      on sm.store_id = s.id and sm.user_id = ${user.id}::uuid
    left join lateral (
      select * from public.shipments x
      where x.sub_order_id = so.id
      order by x.created_at desc limit 1
    ) sh on true
    where (
      s.owner_user_id = ${user.id}::uuid
      or sm.member_role in ('owner','manager','fulfillment')
    )
      and (${status} = '' or so.status::text = ${status})
    order by o.placed_at desc, so.id desc
    limit ${ORDER_HISTORY_PAGE_SIZE + 1}
    offset ${(page - 1) * ORDER_HISTORY_PAGE_SIZE}
  `);

  const { orders: visibleRows, hasNextPage } = sliceOrderHistoryPage(rows);
  const orders = visibleRows.map((row) => ({
    subOrderId: String(row.sub_order_id),
    subOrderNumber: String(row.sub_order_number),
    orderNumber: String(row.order_number),
    status: String(row.status),
    orderStatus: String(row.order_status),
    amount: Number(row.subtotal_amount),
    currency: String(row.currency).trim(),
    placedAt: new Date(String(row.placed_at)).toISOString(),
    items: Array.isArray(row.items) ? row.items.map((rawItem) => {
      const item = rawItem as {
        title?: unknown;
        sku?: unknown;
        quantity?: unknown;
        condition?: unknown;
        unitPriceAmount?: unknown;
        lineTotalAmount?: unknown;
        imageKey?: unknown;
      };
      return {
        title: String(item.title ?? "Produk"),
        sku: String(item.sku ?? "—"),
        quantity: Number(item.quantity ?? 0),
        condition: String(item.condition ?? "—"),
        unitPriceAmount: Number(item.unitPriceAmount ?? 0),
        lineTotalAmount: Number(item.lineTotalAmount ?? 0),
        imageUrl: resolvePublicImageUrl(item.imageKey == null ? null : String(item.imageKey)),
      };
    }) : [],
    courierCode: row.courier_code == null ? "" : String(row.courier_code),
    serviceName: row.service_name == null ? "" : String(row.service_name),
    trackingNumber: row.tracking_number == null ? "" : String(row.tracking_number),
    shipmentStatus: row.shipment_status == null ? "" : String(row.shipment_status),
    shippedAt: row.shipped_at == null ? null : new Date(String(row.shipped_at)).toISOString(),
    trackingEvents: Array.isArray(row.tracking_events) ? row.tracking_events.map((event) => {
      const item = event as { description?: unknown; eventTime?: unknown };
      return { description: String(item.description ?? ""), eventTime: String(item.eventTime ?? "") };
    }) : [],
  }));

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <SellerWorkspaceNav active="orders" />
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/seller/dashboard" className="text-sm font-semibold text-sky-700 hover:underline">← Kembali ke Seller Center</Link><Link href="/seller/finance" className="rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:border-sky-500">Laporan penjualan</Link></div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">Seller Center</p>
      <h1 className="mt-2 text-3xl font-black">Pesanan & Pengiriman</h1>
      <p className="mt-2 text-sm text-gray-500">Daftar pesanan toko Anda. Tindakan fulfillment tersedia setelah pembayaran dikonfirmasi lunas; pesanan yang menunggu pembayaran hanya ditampilkan sebagai informasi.</p>
      <form method="get" className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4">
        <label className="text-xs font-semibold text-gray-600">Filter status
          <select name="status" defaultValue={status} className="mt-1 block h-10 min-w-56 rounded-lg border border-gray-300 bg-white px-3 text-sm">
            <option value="">Semua status</option>
            {SELLER_ORDER_STATUSES.map((value) => <option key={value} value={value}>{getSellerOrderStatusLabel(value)}</option>)}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-lg bg-[#111318] px-4 text-xs font-bold text-white">Terapkan filter</button>
        {status ? <Link href="/seller/orders" className="inline-flex h-10 items-center px-2 text-xs font-semibold text-sky-700 hover:underline">Hapus filter</Link> : null}
      </form>
      <p className="mt-3 text-xs text-gray-500">
        Menampilkan {orders.length ? (page - 1) * ORDER_HISTORY_PAGE_SIZE + 1 : 0}–{(page - 1) * ORDER_HISTORY_PAGE_SIZE + orders.length} pesanan
        {status ? ` dengan status ${getSellerOrderStatusLabel(status)}` : ""}.
      </p>
      <SellerFulfillment orders={orders} emptyMessage={status ? "Tidak ada pesanan dengan status ini." : "Belum ada pesanan untuk toko ini."} />
      <nav aria-label="Navigasi halaman pesanan" className="mt-6 flex items-center justify-between">
        {page > 1 ? <Link rel="prev" href={`/seller/orders?${status ? `status=${status}&` : ""}page=${page - 1}`} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:border-sky-500">← Sebelumnya</Link> : <span />}
        <span className="text-xs text-gray-500">Halaman {page}</span>
        {hasNextPage ? <Link rel="next" href={`/seller/orders?${status ? `status=${status}&` : ""}page=${page + 1}`} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:border-sky-500">Berikutnya →</Link> : <span />}
      </nav>
    </div>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}



