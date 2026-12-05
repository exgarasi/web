import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerFulfillment } from "./seller-fulfillment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SellerOrdersPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");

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
          'quantity', oi.quantity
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
    order by o.placed_at desc
    limit 100
  `);

  const orders = rows.map((row) => ({
    subOrderId: String(row.sub_order_id),
    subOrderNumber: String(row.sub_order_number),
    orderNumber: String(row.order_number),
    status: String(row.status),
    orderStatus: String(row.order_status),
    amount: Number(row.subtotal_amount),
    currency: String(row.currency).trim(),
    placedAt: new Date(String(row.placed_at)).toISOString(),
    items: Array.isArray(row.items) ? row.items as { title: string; sku: string; quantity: number }[] : [],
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
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/seller/dashboard" className="text-sm font-semibold text-sky-700 hover:underline">← Kembali ke Seller Center</Link><Link href="/seller/finance" className="rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:border-sky-500">Laporan penjualan</Link></div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">Seller Center</p>
      <h1 className="mt-2 text-3xl font-black">Pesanan & Pengiriman</h1>
      <p className="mt-2 text-sm text-gray-500">Proses pesanan yang sudah lunas, masukkan kurir dan nomor resi, lalu tambahkan pembaruan tracking.</p>
      <SellerFulfillment orders={orders} />
    </div>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}

