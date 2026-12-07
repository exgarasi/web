"use client";

import Link from "next/link";
import { LocaleText } from "@/components/locale-text";
import { useLocale } from "@/components/locale-provider";
import { formatOrderHistoryCurrency, formatOrderHistoryDate } from "@/lib/order-history";

type Fulfillment = { number: string; status: string; store: string; courier: string | null; tracking: string | null };
type Order = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string | null;
  total_amount: string | number;
  currency: string;
  placed_at: string;
  fulfillment: Fulfillment[];
};

const labels: Record<string, [string, string]> = {
  pending_payment: ["Menunggu pembayaran", "Awaiting payment"], paid: ["Dibayar", "Paid"], processing: ["Diproses", "Processing"],
  awaiting_fulfillment: ["Menunggu diproses", "Awaiting fulfillment"], ready_to_ship: ["Siap dikirim", "Ready to ship"],
  partially_shipped: ["Sebagian dikirim", "Partially shipped"], shipped: ["Dikirim", "Shipped"], completed: ["Selesai", "Completed"],
  cancelled: ["Dibatalkan", "Cancelled"], refunded: ["Dikembalikan", "Refunded"], partially_refunded: ["Pengembalian sebagian", "Partially refunded"],
  pending: ["Menunggu pembayaran", "Pending"], failed: ["Gagal", "Failed"], expired: ["Kedaluwarsa", "Expired"],
};

export function OrderHistory({ orders, page, hasNextPage }: { orders: Order[]; page: number; hasNextPage: boolean }) {
  const { locale } = useLocale();
  const id = locale === "id";
  const previousHref = page === 2 ? "/orders" : `/orders?page=${page - 1}`;
  const nextHref = `/orders?page=${page + 1}`;

  return <>
    <p className="mt-6 text-xs font-bold tracking-[.2em] text-sky-600">BUYER / <LocaleText id="PESANAN" en="ORDERS" /></p>
    <h1 className="mt-2 text-3xl font-black"><LocaleText id="Riwayat pesanan" en="Order history" /></h1>
    <p className="mt-2 text-sm text-gray-500"><LocaleText id="Pantau pembayaran, proses pesanan, dan pengiriman dari semua toko." en="Follow payment, order processing, and shipping across your stores." /></p>
    {orders.length === 0 ? <div className="mt-8 rounded-2xl border bg-white p-10 text-center">
      <p className="font-bold"><LocaleText id={page === 1 ? "Belum ada pesanan" : "Tidak ada pesanan pada halaman ini"} en={page === 1 ? "No orders yet" : "No orders on this page"} /></p>
      {page === 1 ? <Link href="/catalog" className="mt-4 inline-flex rounded-xl bg-[#001424] px-5 py-3 text-xs font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><LocaleText id="Jelajahi marketplace" en="Browse marketplace" /></Link>
        : <Link href={previousHref} className="mt-4 inline-flex rounded-xl bg-[#001424] px-5 py-3 text-xs font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><LocaleText id="Kembali ke pesanan sebelumnya" en="Back to previous orders" /></Link>}
    </div> : <>
      <div className="mt-8 space-y-4">
        {orders.map(order => <article key={order.id} className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs text-gray-500"><LocaleText id="Nomor pesanan" en="Order number" /></p>
              <h2 className="mt-1 font-bold">{order.order_number}</h2>
              <p className="mt-1 text-xs text-gray-500">{formatOrderHistoryDate(order.placed_at, locale)}</p>
            </div>
            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700">
                {labels[order.status] ? <LocaleText id={labels[order.status][0]} en={labels[order.status][1]} /> : order.status}
              </span>
              <span className="text-[11px] text-gray-500">
                <LocaleText id="Status pembayaran:" en="Payment status:" />{" "}
                <strong>{order.payment_status && labels[order.payment_status]
                  ? <LocaleText id={labels[order.payment_status][0]} en={labels[order.payment_status][1]} />
                  : <LocaleText id="Belum tersedia" en="Unavailable" />}</strong>
              </span>
            </div>
          </div>
          {order.fulfillment.length > 0 && <div className="mt-4 space-y-2 border-t pt-4">
            {order.fulfillment.map(item => <div key={item.number} className="flex flex-wrap justify-between gap-2 text-xs">
              <span className="text-gray-600">{item.store} · {item.number}</span>
              <span className="font-semibold">
                {labels[item.status] ? <LocaleText id={labels[item.status][0]} en={labels[item.status][1]} /> : item.status}
                {item.tracking ? ` · ${item.courier?.toUpperCase() ?? ""} ${item.tracking}` : ""}
              </span>
            </div>)}
          </div>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="font-bold">{formatOrderHistoryCurrency(Number(order.total_amount), order.currency, locale)}</p>
            <Link href={`/orders/${order.id}`} className="rounded-xl bg-[#001424] px-4 py-2.5 text-xs font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><LocaleText id="Lihat detail & tracking" en="View details & tracking" /></Link>
          </div>
        </article>)}
      </div>
      <nav aria-label={id ? "Halaman riwayat pesanan" : "Order history pages"} className="mt-6 flex items-center justify-between gap-3">
        {page > 1 ? <Link rel="prev" href={previousHref} className="rounded-xl bg-[#001424] px-4 py-2.5 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><LocaleText id="Sebelumnya" en="Previous" /></Link> : <span />}
        <span aria-current="page" className="text-sm text-gray-600"><LocaleText id="Halaman" en="Page" /> {page}</span>
        {hasNextPage ? <Link rel="next" href={nextHref} className="rounded-xl bg-[#001424] px-4 py-2.5 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]"><LocaleText id="Berikutnya" en="Next" /></Link> : <span />}
      </nav>
    </>}
  </>;
}
