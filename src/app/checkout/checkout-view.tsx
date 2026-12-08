"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LanguageSwitcher, useLocale } from "@/components/locale-provider";
import { isManualPaymentMethodAvailable } from "@/lib/checkout-payment-methods";

type Address = {
  id: string;
  recipient_name: string;
  phone: string;
  address_line: string;
  village: string | null;
  district: string | null;
  city: string;
  province: string;
  postal_code: string | null;
  is_default: boolean;
};
type CheckoutData = {
  addresses: Address[];
  cart: { item_count: number; subtotal: string; currency: string | null; currency_count: number; vehicle_item_count: number; available: boolean };
};
type AddressForm = {
  recipientName: string; phone: string; addressLine: string; village: string;
  district: string; city: string; province: string; postalCode: string; isDefault: boolean;
};
const emptyAddress: AddressForm = {
  recipientName: "", phone: "", addressLine: "", village: "", district: "",
  city: "", province: "", postalCode: "", isDefault: true,
};


export function CheckoutView() {
  const router = useRouter();
  const { locale, formatAmount } = useLocale();
  const id = locale === "id";
  const money = (amount: number, currency: string) => formatAmount(amount, currency);
  const [data, setData] = useState<CheckoutData | null>(null);
  const [addressId, setAddressId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"manual_bank_transfer" | "manual_qris">("manual_bank_transfer");
  const [form, setForm] = useState<AddressForm>(emptyAddress);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const idempotencyKey = useRef("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/checkout", { cache: "no-store" });
      if (response.status === 401) { router.replace("/sign-in?callbackURL=%2Fcheckout"); return; }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || (id ? "Gagal memuat checkout." : "Could not load checkout."));
      setData(payload);
      const defaultAddress = payload.addresses?.find((item: Address) => item.is_default) ?? payload.addresses?.[0];
      if (defaultAddress) setAddressId(defaultAddress.id);
      else setShowForm(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : id ? "Terjadi kesalahan." : "Something went wrong.");
    }
  }, [router, id]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function saveAddress() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/addresses", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || (id ? "Gagal menyimpan alamat." : "Could not save address."));
      setShowForm(false);
      setForm(emptyAddress);
      await load();
      setAddressId(payload.address.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : id ? "Gagal menyimpan alamat." : "Could not save address.");
    } finally { setBusy(false); }
  }

  async function placeOrder() {
    if (!addressId) { setError(id ? "Pilih alamat pengiriman terlebih dahulu." : "Select a shipping address first."); return; }
    const selectedMethod = isManualPaymentMethodAvailable(paymentMethod, data?.cart.currency)
      ? paymentMethod
      : "manual_bank_transfer";
    if (!data?.cart.currency || !isManualPaymentMethodAvailable(selectedMethod, data.cart.currency)) {
      setError(id ? "Mata uang keranjang belum memiliki metode pembayaran yang tersedia." : "No payment method is available for this cart currency.");
      return;
    }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addressId, paymentMethod: selectedMethod, idempotencyKey: idempotencyKey.current || (idempotencyKey.current = crypto.randomUUID()) }),
      });
      const payload = await response.json();
      if (payload.code === "VEHICLE_NOT_PURCHASABLE") {
        throw new Error(id
          ? "Kendaraan tidak dapat dibeli lewat checkout. Hapus kendaraan dari keranjang dan hubungi penjual."
          : "Vehicles cannot be purchased through checkout. Remove the vehicle from your cart and contact the seller.");
      }
      if (!response.ok) throw new Error(payload.error || (id ? "Gagal membuat pesanan." : "Could not place order."));
      router.push("/orders/" + payload.order.order_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : id ? "Gagal membuat pesanan." : "Could not place order.");
    } finally { setBusy(false); }
  }

  if (!data && error) return <section className="mx-auto max-w-xl rounded-3xl border border-amber-200 bg-white p-6 text-center sm:p-10">
    <h1 className="text-lg font-bold">{id ? "Checkout belum dapat dimuat" : "Checkout could not load"}</h1>
    <p role="alert" className="mt-3 text-sm leading-6 text-[#667085]">{error}</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <button type="button" onClick={() => void load()} className="min-h-11 rounded-full bg-[#001424] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id ? "Coba lagi" : "Try again"}</button>
      <Link href="/cart" className="inline-flex min-h-11 items-center rounded-full bg-[#001424] px-5 py-3 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id ? "Kembali ke keranjang" : "Back to cart"}</Link>
    </div>
  </section>;
  if (!data) return <div role="status" aria-live="polite" className="rounded-3xl border bg-white p-12 text-center text-sm text-[#667085]">{id ? "Memuat checkout..." : "Loading checkout..."}</div>;
  const currency = data.cart.currency || "IDR";
  const hasVehicleItem = data.cart.vehicle_item_count > 0;
  const cartReady = data.cart.item_count > 0 && data.cart.currency_count === 1 && data.cart.available && !hasVehicleItem;
  const selectedPaymentMethod = isManualPaymentMethodAvailable(paymentMethod, data.cart.currency)
    ? paymentMethod
    : "manual_bank_transfer";

  return <main className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_340px]">
    <div className="col-span-full flex justify-end"><LanguageSwitcher /></div>
    <section className="space-y-5">
      <div className="rounded-3xl border border-[#e5eaf0] bg-white p-6">
        <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#168cf0]">01 · {id ? "Pengiriman" : "Shipping"}</p><h1 className="mt-2 text-xl font-black">{id ? "Alamat pengiriman" : "Shipping address"}</h1></div>
          <button onClick={() => setShowForm(!showForm)} className="rounded-full bg-[#001424] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{showForm ? id ? "Tutup" : "Close" : id ? "Tambah alamat" : "Add address"}</button></div>
        {data.addresses.length > 0 && !showForm && <div className="mt-5 space-y-3">{data.addresses.map(address => <label key={address.id} className={`flex cursor-pointer gap-3 rounded-2xl border p-4 ${addressId === address.id ? "border-[#168cf0] bg-[#f2f8ff]" : "border-[#e5eaf0]"}`}>
          <input type="radio" name="address" checked={addressId === address.id} onChange={() => setAddressId(address.id)} />
          <span className="min-w-0 text-sm"><strong>{address.recipient_name}</strong> · {address.phone}<span className="mt-1 block text-[#667085]">{address.address_line}{address.village ? ", "+address.village : ""}{address.district ? ", "+address.district : ""}, {address.city}, {address.province} {address.postal_code || ""}</span></span>
        </label>)}</div>}
        {showForm && <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {([
            ["recipientName",id ? "Nama penerima" : "Recipient name"],["phone",id ? "Nomor WhatsApp/telepon" : "WhatsApp / phone number"],["addressLine",id ? "Alamat lengkap" : "Street address"],["village",id ? "Kelurahan/desa" : "Village"],["district",id ? "Kecamatan" : "District"],["city",id ? "Kota/kabupaten" : "City / regency"],["province",id ? "Provinsi" : "Province"],["postalCode",id ? "Kode pos" : "Postal code"],
          ] as const).map(([key,label]) => <label key={key} className={`text-xs font-semibold text-[#475467] ${key === "addressLine" ? "sm:col-span-2" : ""}`}>{label}<input value={form[key]} onChange={e=>setForm(old=>({...old,[key]:e.target.value}))} className="mt-1.5 w-full rounded-xl border border-[#d0d5dd] px-3 py-2.5 text-sm outline-none focus:border-[#168cf0]" /></label>)}
          <button disabled={busy} onClick={()=>void saveAddress()} className="rounded-full bg-[#001424] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white sm:col-span-2">{id ? "Simpan alamat" : "Save address"}</button>
        </div>}
      </div>
      <div className="rounded-3xl border border-[#e5eaf0] bg-white p-6">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#168cf0]">02 · {id ? "Pembayaran" : "Payment"}</p><h2 className="mt-2 text-xl font-black">{id ? "Pilih metode pembayaran" : "Choose payment method"}</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className={`cursor-pointer rounded-2xl border p-4 ${selectedPaymentMethod === "manual_bank_transfer" ? "border-[#168cf0] bg-[#f2f8ff]" : "border-[#e5eaf0]"}`}><input type="radio" name="payment" checked={selectedPaymentMethod==="manual_bank_transfer"} onChange={()=>setPaymentMethod("manual_bank_transfer")} /> <strong className="ml-2 text-sm">{id ? "Transfer bank" : "Bank transfer"}</strong><span className="mt-2 block text-xs text-[#667085]">{id ? "Konfirmasi manual oleh admin" : "Manually verified by admin"}</span></label>
          <label className={`cursor-pointer rounded-2xl border p-4 ${selectedPaymentMethod === "manual_qris" ? "border-[#168cf0] bg-[#f2f8ff]" : "border-[#e5eaf0]"} ${currency === "USD" ? "cursor-not-allowed opacity-55" : ""}`}><input type="radio" name="payment" checked={selectedPaymentMethod==="manual_qris"} disabled={currency !== "IDR"} onChange={()=>setPaymentMethod("manual_qris")} /> <strong className="ml-2 text-sm">QRIS</strong><span className="mt-2 block text-xs text-[#667085]">{currency === "USD" ? (id ? "QRIS hanya tersedia untuk pembayaran IDR." : "QRIS is available for IDR payments only.") : (id ? "Konfirmasi manual oleh admin" : "Manually verified by admin")}</span></label>
        </div>
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{id ? "Instruksi rekening dan QRIS hanya akan ditampilkan jika admin telah mengonfigurasi data pembayaran resmi." : "Bank and QRIS instructions appear after admin configures official payment details."}</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </section>
    <aside className="h-fit rounded-3xl border border-[#e5eaf0] bg-white p-6">
      <h2 className="font-bold">{id ? "Ringkasan pesanan" : "Order summary"}</h2>
      <div className="mt-5 flex justify-between text-sm text-[#667085]"><span>Produk ({data.cart.item_count} item)</span><strong className="text-[#202733]">{money(Number(data.cart.subtotal),currency)}</strong></div>
      <div className="mt-3 flex justify-between text-sm text-[#667085]"><span>{id ? "Ongkos kirim" : "Shipping"}</span><span>{id ? "Dikonfirmasi admin" : "Confirmed by admin"}</span></div>
      <div className="my-5 border-t" />
      <div className="flex justify-between"><strong>{id ? "Total sementara" : "Estimated total"}</strong><strong>{money(Number(data.cart.subtotal),currency)}</strong></div>
      <button disabled={!cartReady || !addressId || busy || showForm} onClick={()=>void placeOrder()} className="mt-6 w-full rounded-full bg-[#001424] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">{busy ? id ? "Memproses..." : "Processing..." : id ? "Buat pesanan" : "Place order"}</button>
      {!cartReady && <p className="mt-3 text-xs leading-5 text-amber-700">{hasVehicleItem ? (id ? "Kendaraan tidak dapat dibeli melalui checkout. Hapus kendaraan dari keranjang dan hubungi penjual dari detail kendaraan." : "Vehicles cannot be purchased through checkout. Remove them from your cart and contact the seller from the vehicle details.") : id ? "Keranjang kosong, mata uang tercampur, atau ada produk yang tidak tersedia." : "Your cart is empty, mixes currencies, or contains unavailable listings."}</p>}
      <Link href="/cart" className="mt-4 block text-center text-xs font-semibold text-[#667085]">{id ? "Kembali ke keranjang" : "Back to cart"}</Link>
    </aside>
  </main>;
}
