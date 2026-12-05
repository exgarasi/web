import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { LocaleText } from "@/components/locale-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const labels: Record<string, [string, string]> = {
  pending_payment: ["Menunggu pembayaran", "Awaiting payment"], paid: ["Dibayar", "Paid"], processing: ["Diproses", "Processing"],
  awaiting_fulfillment: ["Menunggu diproses", "Awaiting fulfillment"], ready_to_ship: ["Siap dikirim", "Ready to ship"],
  partially_shipped: ["Sebagian dikirim", "Partially shipped"], shipped: ["Dikirim", "Shipped"], completed: ["Selesai", "Completed"],
  cancelled: ["Dibatalkan", "Cancelled"], refunded: ["Dikembalikan", "Refunded"], partially_refunded: ["Pengembalian sebagian", "Partially refunded"],
  pending: ["Menunggu pembayaran", "Pending"], failed: ["Gagal", "Failed"], expired: ["Kedaluwarsa", "Expired"],
};

export default async function BuyerOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?callbackURL=%2Forders");

  const orders = await withAuthenticatedDb(tx => tx`
    select o.id, o.order_number, o.status::text as status, p.status::text as payment_status, o.total_amount,
      o.currency, o.placed_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'number', so.sub_order_number,
          'status', so.status::text,
          'store', s.name,
          'courier', sh.courier_code,
          'tracking', sh.tracking_number
        ) order by so.created_at)
        from public.sub_orders so
        join public.stores s on s.id = so.store_id
        left join lateral (
          select courier_code, tracking_number
          from public.shipments
          where sub_order_id = so.id
          order by created_at desc limit 1
        ) sh on true
        where so.order_id = o.id
      ), '[]'::jsonb) as fulfillment
    from public.orders o
    left join lateral (
      select status from public.payments where order_id = o.id order by created_at desc limit 1
    ) p on true
    where o.buyer_user_id = ${user.id}::uuid
    order by o.placed_at desc
    limit 100
  `);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="account" />
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <Link href="/account/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Kembali ke akun</Link>
      <p className="mt-6 text-xs font-bold tracking-[.2em] text-sky-600">BUYER / PESANAN</p>
      <h1 className="mt-2 text-3xl font-black">Riwayat pesanan</h1>
      <p className="mt-2 text-sm text-gray-500">Pantau pembayaran, proses pesanan, dan pengiriman dari semua toko.</p>
      {orders.length === 0 ? <div className="mt-8 rounded-2xl border bg-white p-10 text-center">
        <p className="font-bold">Belum ada pesanan</p>
        <Link href="/catalog" className="mt-4 inline-flex rounded-xl bg-[#111318] px-5 py-3 text-xs font-bold text-white">Jelajahi marketplace</Link>
      </div> : <div className="mt-8 space-y-4">
        {orders.map(order => {
          const fulfillment = Array.isArray(order.fulfillment) ? order.fulfillment as {number:string;status:string;store:string;courier:string|null;tracking:string|null}[] : [];
          return <article key={String(order.id)} className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs text-gray-500">Nomor pesanan</p><h2 className="mt-1 font-bold">{String(order.order_number)}</h2><p className="mt-1 text-xs text-gray-500">{new Date(String(order.placed_at)).toLocaleString("id-ID")}</p></div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end"><span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700">{labels[String(order.status)] ? <LocaleText id={labels[String(order.status)][0]} en={labels[String(order.status)][1]} /> : String(order.status)}</span><span className="text-[11px] text-gray-500"><LocaleText id="Status pembayaran:" en="Payment status:" /> <strong>{labels[String(order.payment_status)] ? <LocaleText id={labels[String(order.payment_status)][0]} en={labels[String(order.payment_status)][1]} /> : <LocaleText id="Belum tersedia" en="Unavailable" />}</strong></span></div>
            </div>
            {fulfillment.length ? <div className="mt-4 space-y-2 border-t pt-4">
              {fulfillment.map(item => <div key={item.number} className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="text-gray-600">{item.store} · {item.number}</span>
                <span className="font-semibold">{labels[item.status] ? <LocaleText id={labels[item.status][0]} en={labels[item.status][1]} /> : item.status}{item.tracking ? ` · ${item.courier?.toUpperCase() ?? ""} ${item.tracking}` : ""}</span>
              </div>)}
            </div> : null}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="font-bold">{new Intl.NumberFormat("id-ID",{style:"currency",currency:String(order.currency).trim(),maximumFractionDigits:0}).format(Number(order.total_amount))}</p>
              <Link href={`/orders/${String(order.id)}`} className="rounded-xl bg-[#111318] px-4 py-2.5 text-xs font-bold text-white">Lihat detail & tracking</Link>
            </div>
          </article>;
        })}
      </div>}
    </section>
  </main>;
}

