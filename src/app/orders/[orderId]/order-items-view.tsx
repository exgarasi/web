"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { formatOrderItemAmount, type OrderItemDetail } from "@/lib/order-item-details";

type LoadState = "loading" | "ready" | "empty" | "error";

function conditionLabel(condition: string, id: boolean) {
  const labels: Record<string, [string, string]> = {
    new: ["Baru", "New"],
    used: ["Bekas", "Used"],
    refurbished: ["Rekondisi", "Refurbished"],
  };
  return labels[condition]?.[id ? 0 : 1] ?? condition;
}

function ItemImage({ item, id }: { item: OrderItemDetail; id: boolean }) {
  const [failed, setFailed] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const imageUrl = failed ? null : item.imageUrls[selectedIndex] ?? item.imageUrl;

  return (
    <div className="w-24 shrink-0 sm:w-28">
      <div className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={item.imageAlt || item.title}
            fill
            unoptimized
            sizes="112px"
            onError={() => setFailed(true)}
            className="object-contain p-2"
          />
        ) : (
          <div className="grid h-full place-items-center px-2 text-center text-[11px] font-medium leading-4 text-slate-500">
            {id ? "Foto tidak tersedia" : "Image unavailable"}
          </div>
        )}
      </div>
      {!failed && item.imageUrls.length > 1 ? <div className="mt-2 grid grid-cols-4 gap-1" aria-label={id ? "Foto produk" : "Product photos"}>
        {item.imageUrls.map((url, index) => <button key={`${url}-${index}`} type="button" onClick={() => setSelectedIndex(index)} aria-label={id ? `Tampilkan foto ${index + 1}` : `Show photo ${index + 1}`} aria-current={selectedIndex === index ? "true" : undefined} className={`relative aspect-square overflow-hidden rounded-md border bg-[#001424] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#008eff] ${selectedIndex === index ? "border-[#001424]" : "border-slate-200"}`}>
          <Image src={url} alt="" fill unoptimized sizes="28px" className="object-contain p-0.5" />
        </button>)}
      </div> : null}
    </div>
  );
}

export function OrderItemsView({ orderId, currency }: { orderId: string; currency: string }) {
  const { locale } = useLocale();
  const id = locale === "id";
  const router = useRouter();
  const [items, setItems] = useState<OrderItemDetail[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading");
    setError("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/items`, {
        cache: "no-store",
        signal,
      });
      const payload = await response.json().catch(() => null) as { items?: OrderItemDetail[]; error?: string } | null;
      if (response.status === 401) {
        router.replace(`/sign-in?callbackURL=${encodeURIComponent(`/orders/${orderId}`)}`);
        return;
      }
      if (!response.ok || !payload || !Array.isArray(payload.items)) {
        throw new Error(payload?.error || (id ? "Rincian barang belum dapat dimuat." : "Could not load the ordered items."));
      }
      setItems(payload.items);
      setState(payload.items.length ? "ready" : "empty");
    } catch (loadError) {
      if (loadError instanceof DOMException && loadError.name === "AbortError") return;
      setError(loadError instanceof Error ? loadError.message : (id ? "Terjadi kesalahan saat memuat barang." : "There was a problem loading the items."));
      setState("error");
    }
  }, [id, orderId, router]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return load(controller.signal);
      return undefined;
    });
    return () => controller.abort();
  }, [load]);

  return (
    <section aria-labelledby="ordered-items-heading" className="rounded-3xl border border-[#e5eaf0] bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#168cf0]">{id ? "Rincian pembelian" : "Purchase details"}</p>
          <h2 id="ordered-items-heading" className="mt-1 text-lg font-black">{id ? "Barang yang dipesan" : "Items in this order"}</h2>
        </div>
        {state === "ready" ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          {items.length} {id ? "barang" : items.length === 1 ? "item" : "items"}
        </span> : null}
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        {id
          ? "Nama, SKU, kondisi, dan harga mengikuti saat pesanan dibuat. Foto dan spesifikasi diambil dari listing saat ini, sehingga dapat berbeda jika penjual memperbaruinya."
          : "Names, SKU, condition, and prices reflect checkout. Photos and specifications come from the current listing and may change if the seller updates it."}
      </p>

      {state === "loading" ? <p role="status" className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{id ? "Memuat rincian barang…" : "Loading ordered items…"}</p> : null}
      {state === "error" ? <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" onClick={() => void load()} className="mt-3 min-h-10 rounded-lg bg-[#001424] px-4 font-semibold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
          {id ? "Coba muat lagi" : "Retry loading"}
        </button>
      </div> : null}
      {state === "empty" ? <p role="status" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        {id ? "Rincian barang untuk pesanan ini belum tersedia." : "Item details are not available for this order."}
      </p> : null}

      {state === "ready" ? <ul className="mt-5 divide-y divide-slate-200">
        {items.map((item) => <li key={item.id} className="py-5 first:pt-0 last:pb-0">
          <div className="flex min-w-0 gap-4">
            <ItemImage item={item} id={id} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{item.storeName}</p>
              <h3 className="mt-1 break-words text-sm font-bold leading-5 text-slate-950">{item.title}</h3>
              {item.brandName || item.categoryName ? <p className="mt-1 text-xs text-slate-600">{[item.brandName, item.categoryName].filter(Boolean).join(" · ")}</p> : null}
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-3">
                <div className="min-w-0"><dt className="text-slate-500">SKU</dt><dd className="mt-0.5 break-all font-medium text-slate-800">{item.sku}</dd></div>
                <div><dt className="text-slate-500">{id ? "Kondisi" : "Condition"}</dt><dd className="mt-0.5 font-medium text-slate-800">{conditionLabel(item.condition, id)}</dd></div>
                <div><dt className="text-slate-500">{id ? "Jumlah" : "Quantity"}</dt><dd className="mt-0.5 font-medium text-slate-800">{item.quantity}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-slate-600">
                {formatOrderItemAmount(item.unitPrice, currency, locale)} {id ? "per barang" : "each"}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-950">{id ? "Total barang:" : "Item total:"} {formatOrderItemAmount(item.lineTotal, currency, locale)}</p>
              <p className="mt-1 text-[11px] text-slate-500">{id ? "Bagian dari pesanan toko" : "Part of store order"} {item.subOrderNumber}</p>
              {item.productDetails.length ? <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <summary className="cursor-pointer text-xs font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600">{id ? "Lihat spesifikasi & detail produk" : "View product specifications & details"}</summary>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3">
                  {item.productDetails.map((detail) => <div key={detail.key} className={detail.key === "details" ? "col-span-2 sm:col-span-3" : "min-w-0"}>
                    <dt className="text-[11px] text-slate-500">{id ? detail.labelId : detail.labelEn}</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-medium text-slate-800">{id ? detail.valueId : detail.valueEn}</dd>
                  </div>)}
                </dl>
              </details> : null}
            </div>
          </div>
        </li>)}
      </ul> : null}
    </section>
  );
}
