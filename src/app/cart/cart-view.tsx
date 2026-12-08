"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { getCartItemQuantityLimit } from "@/lib/cart-quantity";
import { isVehicleProductType } from "@/lib/catalog-query";

type CartItem = {
  item_id: string;
  quantity: number;
  listing_id: string;
  product_type: string;
  title: string;
  sku: string;
  price_amount: string;
  currency: string;
  condition: string;
  stock: number;
  image_key: string | null;
  store_name: string;
  image_url?: string | null;
};

export function CartView() {
  const router = useRouter();
  const { locale, formatAmount } = useLocale();
  const isIndonesian = locale === "id";
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/cart/items", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/sign-in?callbackURL=%2Fcart");
        return;
      }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Gagal memuat keranjang.");
      setItems(payload.items || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function changeQuantity(item: CartItem, quantity: number) {
    const limit = getCartItemQuantityLimit(item.stock);
    if (quantity < 1 || quantity > limit) return;

    setBusyId(item.item_id);
    setError("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.item_id, quantity }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Gagal mengubah jumlah.");
      setItems((current) => current.map((entry) => entry.item_id === item.item_id ? { ...entry, quantity } : entry));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Terjadi kesalahan.");
    } finally {
      setBusyId("");
    }
  }

  async function removeItem(item: CartItem) {
    setBusyId(item.item_id);
    setError("");
    try {
      const response = await fetch(`/api/cart/items?itemId=${encodeURIComponent(item.item_id)}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Gagal menghapus produk.");
      setItems((current) => current.filter((entry) => entry.item_id !== item.item_id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Terjadi kesalahan.");
    } finally {
      setBusyId("");
    }
  }

  const subtotals = useMemo(() => items.reduce<Record<string, number>>((totals, item) => {
    totals[item.currency] = (totals[item.currency] || 0) + Number(item.price_amount) * item.quantity;
    return totals;
  }, {}), [items]);
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);
  const hasVehicleItem = items.some((item) => isVehicleProductType(item.product_type));

  if (loading) {
    return <div className="rounded-3xl border border-[#e5eaf0] bg-white p-12 text-center text-sm text-[#667085]" role="status">
      {isIndonesian ? "Memuat keranjang..." : "Loading cart..."}
    </div>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 overflow-hidden rounded-3xl border border-[#e5eaf0] bg-white">
        <div className="border-b px-5 py-5 sm:px-6">
          <h1 className="text-xl font-bold">{isIndonesian ? "Keranjang belanja" : "Shopping cart"}</h1>
          <p className="mt-1 text-xs text-[#7b8794]">
            {totalQuantity} {isIndonesian ? "produk" : "items"} · {items.length} {isIndonesian ? "jenis" : "listings"}
          </p>
        </div>

        {error ? <p role="alert" className="mx-5 mt-5 rounded-xl bg-[#fff1f0] p-3 text-sm text-[#b42318] sm:mx-6">{error}</p> : null}

        {items.length === 0 && error ? (
          <div className="px-6 py-16 text-center">
            <p className="font-semibold">{isIndonesian ? "Keranjang belum dapat dimuat" : "Cart could not load"}</p>
            <p className="mt-2 text-sm text-[#7b8794]">{isIndonesian ? "Periksa koneksi lalu coba lagi. Isi keranjang belum dapat dipastikan." : "Check your connection and try again. Cart contents could not be confirmed."}</p>
            <button type="button" onClick={() => void load()} className="mt-5 min-h-11 rounded-full bg-[#001424] px-6 py-3 text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
              {isIndonesian ? "Coba lagi" : "Try again"}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-semibold">{isIndonesian ? "Keranjang masih kosong" : "Your cart is empty"}</p>
            <p className="mt-2 text-sm text-[#7b8794]">{isIndonesian ? "Pilih produk dari Marketplace untuk mulai berbelanja." : "Browse the marketplace to start shopping."}</p>
            <Link href="/catalog" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#001424] px-6 py-3 text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
              {isIndonesian ? "Jelajahi Marketplace" : "Browse marketplace"}
            </Link>
          </div>
        ) : (
          <div className="divide-y">
            {items.map((item) => {
              const quantityLimit = getCartItemQuantityLimit(item.stock);
              return (
                <article key={item.item_id} className="flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#f1f4f7]">
                    {item.image_url ? (
                      <div role="img" aria-label={item.title} className="h-full w-full bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${item.image_url}")` }} />
                    ) : <div className="grid h-full place-items-center text-xs font-black text-[#a2adba]">EXGARASI</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/catalog/${item.listing_id}`} className="block truncate font-semibold hover:text-[#087bd8]">{item.title}</Link>
                    <p className="mt-1 truncate text-xs text-[#7b8794]">SKU {item.sku} · {item.store_name}</p>
                    <p className="mt-2 text-sm font-bold">{formatAmount(Number(item.price_amount), item.currency)}</p>
                    <p className="mt-1 text-[11px] text-[#7b8794]">
                      {isIndonesian ? `Stok ${item.stock} · Maks. ${quantityLimit} per produk` : `Stock ${item.stock} · Max. ${quantityLimit} per listing`}
                    </p>
                    {isVehicleProductType(item.product_type) ? <p className="mt-2 text-xs font-medium text-amber-800">{isIndonesian ? "Kendaraan tidak bisa dibeli lewat checkout. Hapus dari keranjang, atau buka detail untuk menghubungi penjual." : "Vehicles cannot be checked out. Remove this item or open its details to contact the seller."} <Link href={`/catalog/${item.listing_id}`} className="font-bold underline underline-offset-2">{isIndonesian ? "Detail kendaraan" : "Vehicle details"}</Link></p> : null}
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <div className="flex items-center gap-2 rounded-full border px-2 py-1" aria-label={isIndonesian ? "Atur jumlah produk" : "Adjust item quantity"}>
                      <button type="button" aria-label={isIndonesian ? "Kurangi jumlah" : "Decrease quantity"} disabled={busyId === item.item_id || item.quantity <= 1} onClick={() => void changeQuantity(item, item.quantity - 1)} className="h-8 w-8 rounded-full bg-[#001424] font-semibold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c]">−</button>
                      <span className="min-w-6 text-center text-sm font-bold" aria-live="polite">{item.quantity}</span>
                      <button type="button" aria-label={isIndonesian ? "Tambah jumlah" : "Increase quantity"} disabled={busyId === item.item_id || item.quantity >= quantityLimit} onClick={() => void changeQuantity(item, item.quantity + 1)} className="h-8 w-8 rounded-full bg-[#001424] font-semibold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c]">+</button>
                    </div>
                    <button type="button" disabled={busyId === item.item_id} onClick={() => void removeItem(item)} className="min-h-9 rounded-lg bg-[#001424] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">
                      {busyId === item.item_id ? (isIndonesian ? "Memperbarui..." : "Updating...") : isIndonesian ? "Hapus" : "Remove"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <aside className="h-fit rounded-3xl border border-[#e5eaf0] bg-white p-5 sm:p-6">
        <h2 className="font-bold">{isIndonesian ? "Ringkasan belanja" : "Order summary"}</h2>
        <div className="mt-5 space-y-2 text-sm text-[#667085]">
          {Object.entries(subtotals).map(([currency, amount]) => (
            <div key={currency} className="flex justify-between gap-3">
              <span>{isIndonesian ? "Subtotal" : "Subtotal"} ({currency})</span>
              <span className="font-semibold text-[#202733]">{formatAmount(amount, currency)}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-[#98a2b3]">{isIndonesian ? "Ongkos kirim dan total akhir dihitung pada tahap checkout." : "Shipping and final total are calculated at checkout."}</p>
        {items.length === 0 || hasVehicleItem ? (
          <button type="button" disabled className="mt-6 w-full cursor-not-allowed rounded-full bg-[#52606c] px-5 py-3.5 text-center text-sm font-bold text-white">
            {hasVehicleItem ? (isIndonesian ? "Hapus kendaraan untuk checkout" : "Remove vehicle to check out") : isIndonesian ? "Lanjut ke checkout" : "Proceed to checkout"}
          </button>
        ) : (
          <Link href="/checkout" className="mt-6 block w-full rounded-full bg-[#001424] px-5 py-3.5 text-center text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
            {isIndonesian ? "Lanjut ke checkout" : "Proceed to checkout"}
          </Link>
        )}
        {hasVehicleItem ? <p className="mt-3 text-xs leading-5 text-amber-800">{isIndonesian ? "Keranjang harus berisi produk marketplace saja. Kendaraan dijual melalui tanya langsung ke penjual." : "Checkout supports marketplace products only. Contact the seller directly about vehicles."}</p> : null}
        <Link href="/catalog" className="mt-3 block min-h-8 text-center text-xs font-semibold text-[#667085]">{isIndonesian ? "Lanjut belanja" : "Continue shopping"}</Link>
      </aside>
    </div>
  );
}
