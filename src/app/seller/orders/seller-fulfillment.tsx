"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { getNextSellerFulfillmentStatus, getSellerOrderStatusLabel } from "@/lib/seller-order-queue";

type OrderItem = {
  title: string;
  sku: string;
  quantity: number;
  condition: string;
  unitPriceAmount: number;
  lineTotalAmount: number;
  imageUrl: string | null;
};
type SellerOrder = {
  subOrderId: string;
  subOrderNumber: string;
  orderNumber: string;
  status: string;
  orderStatus: string;
  amount: number;
  currency: string;
  placedAt: string;
  items: OrderItem[];
  courierCode: string;
  serviceName: string;
  trackingNumber: string;
  shipmentStatus: string;
  shippedAt: string | null;
  trackingEvents: { description: string; eventTime: string }[];
};

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}

export function SellerFulfillment({ orders, emptyMessage = "Belum ada pesanan untuk toko ini." }: { orders: SellerOrder[]; emptyMessage?: string }) {
  const router = useRouter();
  const [forms, setForms] = useState<Record<string, { courier: string; service: string; tracking: string; description: string }>>({});
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  function setField(order: SellerOrder, key: "courier" | "service" | "tracking" | "description", value: string) {
    setForms((current) => ({
      ...current,
      [order.subOrderId]: {
        ...(current[order.subOrderId] ?? {
          courier: order.courierCode,
          service: order.serviceName,
          tracking: order.trackingNumber,
          description: "",
        }),
        [key]: value,
      },
    }));
  }

  async function updateTracking(order: SellerOrder) {
    const form = forms[order.subOrderId] ?? { courier: order.courierCode, service: order.serviceName, tracking: order.trackingNumber, description: "" };
    if (form.description.trim().length < 3) {
      setErrors(current => ({ ...current, [order.subOrderId]: "Keterangan tracking minimal 3 karakter." }));
      return;
    }
    setBusy(order.subOrderId);
    setErrors(current => ({ ...current, [order.subOrderId]: "" }));
    setFeedback(current => ({ ...current, [order.subOrderId]: "" }));
    try {
      const response = await fetch("/api/seller/orders/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subOrderId: order.subOrderId, description: form.description }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pembaruan tracking gagal.");
      setFeedback(current => ({ ...current, [order.subOrderId]: "Pembaruan tracking berhasil ditambahkan." }));
      setForms(current => ({ ...current, [order.subOrderId]: { ...form, description: "" } }));
      router.refresh();
    } catch (error) {
      setErrors(current => ({ ...current, [order.subOrderId]: error instanceof Error ? error.message : "Pembaruan tracking gagal." }));
    } finally {
      setBusy("");
    }
  }

  async function update(order: SellerOrder, nextStatus: string) {
    const form = forms[order.subOrderId] ?? { courier: order.courierCode, service: order.serviceName, tracking: order.trackingNumber, description: "" };
    if (nextStatus === "shipped" && (!form.courier.trim() || !form.tracking.trim() || form.description.trim().length < 3)) {
      setErrors((current) => ({ ...current, [order.subOrderId]: "Lengkapi kurir, nomor resi, dan keterangan pengiriman." }));
      return;
    }
    setBusy(order.subOrderId);
    setErrors((current) => ({ ...current, [order.subOrderId]: "" }));
    setFeedback((current) => ({ ...current, [order.subOrderId]: "" }));
    try {
      const response = await fetch("/api/seller/orders/fulfillment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subOrderId: order.subOrderId,
          nextStatus,
          courierCode: form.courier,
          serviceName: form.service,
          trackingNumber: form.tracking,
          eventDescription: form.description,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pembaruan pesanan gagal.");
      setFeedback((current) => ({ ...current, [order.subOrderId]: "Status pesanan berhasil diperbarui." }));
      router.refresh();
    } catch (error) {
      setErrors((current) => ({ ...current, [order.subOrderId]: error instanceof Error ? error.message : "Pembaruan pesanan gagal." }));
    } finally {
      setBusy("");
    }
  }

  if (orders.length === 0) return <section className="mt-8 rounded-2xl border bg-white p-8 text-sm text-gray-500">{emptyMessage}</section>;

  return <section className="mt-8 space-y-4">
    {orders.map((order) => {
      const next = getNextSellerFulfillmentStatus(order.status);
      const form = forms[order.subOrderId] ?? { courier: order.courierCode, service: order.serviceName, tracking: order.trackingNumber, description: "" };
      return <article key={order.subOrderId} className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-gray-500">Order {order.orderNumber}</p>
            <h2 className="mt-1 text-lg font-bold">{order.subOrderNumber}</h2>
            <p className="mt-1 text-xs text-gray-500">{new Date(order.placedAt).toLocaleString("id-ID")}</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{getSellerOrderStatusLabel(order.status)}</span>
        </div>
        <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <h3 className="text-sm font-bold">Barang yang dipesan</h3>
          <ul className="mt-3 divide-y divide-gray-200">
            {order.items.map((item, index) => {
              const imageKey = `${order.subOrderId}:${item.sku}:${index}`;
              const hasImage = Boolean(item.imageUrl) && !failedImages[imageKey];
              const condition = item.condition === "new" ? "Baru" : item.condition === "used" ? "Bekas" : item.condition === "refurbished" ? "Rekondisi" : item.condition;
              return <li key={imageKey} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-gray-200 bg-white">
                  {hasImage ? <Image src={item.imageUrl!} alt={`Foto listing ${item.title}`} width={80} height={80} unoptimized className="h-full w-full object-contain" onError={() => setFailedImages((current) => ({ ...current, [imageKey]: true }))} /> : <span className="px-2 text-center text-[10px] font-semibold text-gray-400">Foto tidak tersedia</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold">{item.title}</p>
                  <p className="mt-1 text-xs text-gray-500">SKU {item.sku} · Kondisi {condition}</p>
                  <p className="mt-1 text-xs text-gray-500">{money(item.unitPriceAmount, order.currency)} × {item.quantity}</p>
                  <p className="mt-2 text-[11px] text-gray-400">Foto dari listing saat ini; detail nama, SKU, harga, dan kondisi mengikuti snapshot pesanan.</p>
                </div>
                <p className="shrink-0 text-sm font-bold"><span className="sr-only">Total item: </span>{money(item.lineTotalAmount, order.currency)}</p>
              </li>;
            })}
          </ul>
        </div>
        <p className="mt-4 text-sm font-bold">Subtotal barang: {money(order.amount, order.currency)}</p>
        {order.status === "shipped" && order.trackingNumber ? <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
          <p className="font-semibold">Tracking pengiriman</p>
          <p className="mt-1">{order.courierCode.toUpperCase()} {order.serviceName}</p>
          <p className="font-mono text-xs">{order.trackingNumber}</p>
          <p className="mt-1 text-xs text-gray-500">Dikirim: {order.shippedAt ? new Date(order.shippedAt).toLocaleString("id-ID") : "—"}</p>
          {order.trackingEvents.length ? <ol className="mt-4 space-y-3 border-l border-slate-300 pl-4">
            {order.trackingEvents.map((event, index) => <li key={`${event.eventTime}-${index}`} className="relative text-xs">
              <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-sky-600" aria-hidden="true" />
              <p className="font-medium text-gray-800">{event.description}</p>
              <time className="mt-1 block text-gray-500" dateTime={event.eventTime}>{event.eventTime ? new Date(event.eventTime).toLocaleString("id-ID") : "—"}</time>
            </li>)}
          </ol> : <p className="mt-3 text-xs text-gray-500">Belum ada pembaruan tracking.</p>}
        </div> : null}
        {next || order.status === "shipped" ? <div className="mt-5 border-t pt-4">
          {next === "shipped" || order.status === "shipped" ? <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-gray-600">Kode kurir
              <input value={form.courier} onChange={(event) => setField(order, "courier", event.target.value)} maxLength={32} placeholder="jne, jnt, sicepat" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-gray-600">Layanan
              <input value={form.service} onChange={(event) => setField(order, "service", event.target.value)} maxLength={80} placeholder="REG / YES / EZ" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Nomor resi
              <input value={form.tracking} onChange={(event) => setField(order, "tracking", event.target.value)} maxLength={64} placeholder="Masukkan nomor resi" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Keterangan tracking
              <input value={form.description} onChange={(event) => setField(order, "description", event.target.value)} maxLength={500} placeholder="Paket diserahkan kepada kurir" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>
          </div> : <p className="text-xs text-gray-500">{next === "processing" ? "Konfirmasi bahwa pesanan mulai diproses." : "Konfirmasi barang sudah siap dikirim."}</p>}
          {order.status === "shipped" ? (
            <button type="button" onClick={() => void updateTracking(order)} disabled={busy === order.subOrderId} className="mt-4 rounded-lg bg-[#111318] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {busy === order.subOrderId ? "Menyimpan…" : "Tambah pembaruan tracking"}
            </button>
          ) : (
            <button type="button" onClick={() => void update(order, next!)} disabled={busy === order.subOrderId} className="mt-4 rounded-lg bg-[#111318] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {busy === order.subOrderId ? "Menyimpan…" : next === "processing" ? "Mulai proses" : next === "ready_to_ship" ? "Tandai siap dikirim" : "Konfirmasi dikirim"}
            </button>
          )}
        </div> : null}
        {errors[order.subOrderId] ? <p role="alert" className="mt-3 text-xs text-red-700">{errors[order.subOrderId]}</p> : null}
        {feedback[order.subOrderId] ? <p role="status" className="mt-3 text-xs text-emerald-700">{feedback[order.subOrderId]}</p> : null}
      </article>;
    })}
  </section>;
}



