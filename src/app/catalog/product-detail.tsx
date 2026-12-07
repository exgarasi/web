"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CurrencySwitcher, useLocale } from "@/components/locale-provider";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import { getCartItemQuantityLimit } from "@/lib/cart-quantity";
import { isVehicleProductType } from "@/lib/catalog-query";

type Product = {
  id: string; sku: string; title: string; description: string | null;
  priceAmount: number; currency: string; condition: string; productType: string;
  categoryName: string | null; brandName: string | null; storeName: string;
  storeSlug: string; storeType: string; storeVerified: boolean;
  storeDescription: string | null; stock: number; whatsappNumber: string | null;
  images: { key: string; alt: string | null }[];
  attributes: Record<string, unknown>;
};

export function ProductDetail({ product }: { product: Product }) {
  const { formatAmount, locale } = useLocale();
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState<"cart" | "checkout" | null>(null);
  const [cartMessage, setCartMessage] = useState("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const galleryDialogRef = useRef<HTMLDialogElement>(null);
  const closeGalleryButtonRef = useRef<HTMLButtonElement>(null);
  const id = locale === "id";
  const isVehicle = isVehicleProductType(product.productType);
  const categoryLabels: Record<string,[string,string]> = { Mobil:["Mobil","Cars"], Motor:["Motor","Motorcycles"], Sepeda:["Sepeda","Bicycles"], Skuter:["Skuter","Scooters"], Diecast:["Diecast","Diecast"], "Suku Cadang":["Suku Cadang","Parts"], "Aksesori Otomotif":["Aksesori Otomotif","Automotive accessories"] };
  const categoryName = product.categoryName ? (categoryLabels[product.categoryName]?.[id?0:1] ?? product.categoryName) : (product.attributes.make ? String(product.attributes.make) : ({cars:id?"Mobil":"Cars",motorcycles:id?"Motor":"Motorcycles",bicycles:id?"Sepeda":"Bicycles",scooters:id?"Skuter":"Scooters"} as Record<string,string>)[product.productType] ?? product.productType);
  const imageUrls = product.images.filter((image) => /^https?:\/\//i.test(image.key));
  const productSpecificationFields: [string, string, unknown][] = [
    ["scale", id ? "Skala" : "Scale", product.attributes.scale],
    ["series", id ? "Seri" : "Series", product.attributes.series],
    ["model", id ? "Model" : "Model", product.attributes.model],
    ["year", id ? "Tahun" : "Year", product.attributes.year ?? product.attributes.model_year],
    ["color", id ? "Warna" : "Color", product.attributes.color],
    ["manufacturer_code", id ? "Kode pabrikan" : "Manufacturer code", product.attributes.manufacturer_code],
    ["details", id ? "Detail tambahan" : "Additional details", product.attributes.details],
  ];
  const productSpecifications = productSpecificationFields.filter(([, , value]) => ["string", "number"].includes(typeof value) && String(value).trim() !== "");
  const whatsappUrl = buildWhatsappUrl(product.whatsappNumber, (id ? "Halo, saya tertarik dengan " : "Hello, I am interested in ") + product.title);
  const selectedImage = imageUrls[selectedImageIndex];
  const maxQuantity = getCartItemQuantityLimit(product.stock);

  useEffect(() => {
    if (!galleryOpen) return;
    const dialog = galleryDialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    closeGalleryButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") setSelectedImageIndex((index) => (index - 1 + imageUrls.length) % imageUrls.length);
      if (event.key === "ArrowRight") setSelectedImageIndex((index) => (index + 1) % imageUrls.length);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [galleryOpen, imageUrls.length]);

  async function addToCart(action: "cart" | "checkout") {
    if (pendingAction) return;
    setPendingAction(action);
    setCartMessage("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: product.id, quantity, ...(action === "checkout" ? { intent: "buy_now" } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push(`/sign-in?callbackURL=${encodeURIComponent(`/catalog/${product.id}`)}`);
        return;
      }
      if (response.status === 409 && data.code === "CART_NOT_EMPTY") {
        throw new Error(id
          ? "Keranjang Anda masih berisi produk. Selesaikan dari keranjang atau kosongkan sebelum memakai Beli sekarang."
          : "Your cart already has items. Continue from your cart or empty it before using Buy now.");
      }
      if (!response.ok) throw new Error(data.error || (id ? "Gagal menambahkan produk ke keranjang." : "Could not add listing to cart."));
      if (action === "checkout") {
        router.push("/checkout");
        return;
      }
      setCartMessage(id ? "Produk berhasil ditambahkan ke keranjang." : "Listing added to your cart.");
    } catch (error) {
      setCartMessage(error instanceof Error ? error.message : id ? "Terjadi kesalahan. Silakan coba lagi." : "Something went wrong. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  function moveImage(direction: -1 | 1) {
    setSelectedImageIndex((index) => (index + direction + imageUrls.length) % imageUrls.length);
  }

  const price = formatAmount(product.priceAmount, product.currency);

  return (
    <section className="mx-auto grid max-w-7xl gap-8 px-5 py-8 md:grid-cols-2 md:py-14">
      <div>
        <div className="group relative grid aspect-square place-items-center overflow-hidden rounded-3xl border border-gray-200 bg-gradient-to-br from-gray-100 to-gray-200">
          {selectedImage ? (
            <button type="button" onClick={() => setGalleryOpen(true)} aria-label={id ? `Perbesar foto ${selectedImageIndex + 1} dari ${imageUrls.length}` : `View photo ${selectedImageIndex + 1} of ${imageUrls.length}`} className="absolute inset-0 grid h-full w-full place-items-center focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#008eff]">
              <span role="img" aria-label={selectedImage.alt ?? product.title} className="h-full w-full bg-contain bg-center bg-no-repeat transition-transform duration-300 group-hover:scale-[1.025]" style={{ backgroundImage: `url("${selectedImage.key}")` }} />
              <span className="absolute bottom-4 right-4 flex items-center gap-2 rounded-full bg-[#001424] px-3 py-2 text-xs font-semibold text-white shadow-sm"><ZoomIn size={15} />{id ? "Lihat foto" : "View photo"}</span>
            </button>
          ) : <span className="max-w-full break-words text-[clamp(1.5rem,9vw,3.75rem)] font-black tracking-[.14em] text-gray-300">EXGARASI</span>}
          {imageUrls.length > 1 ? <>
            <button type="button" aria-label={id ? "Foto sebelumnya" : "Previous photo"} onClick={() => moveImage(-1)} className="absolute left-3 grid h-10 w-10 place-items-center rounded-full bg-[#001424] text-white shadow-sm transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff]"><ChevronLeft size={20} /></button>
            <button type="button" aria-label={id ? "Foto berikutnya" : "Next photo"} onClick={() => moveImage(1)} className="absolute right-3 grid h-10 w-10 place-items-center rounded-full bg-[#001424] text-white shadow-sm transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff]"><ChevronRight size={20} /></button>
            <span className="absolute bottom-4 left-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white">{selectedImageIndex + 1} / {imageUrls.length}</span>
          </> : null}
        </div>
        {imageUrls.length > 1 ? <div className="mt-3 grid grid-cols-5 gap-2 sm:gap-3" aria-label={id ? "Pilih foto produk" : "Choose a product photo"}>{imageUrls.map((image, index) => <button key={image.key} type="button" onClick={() => setSelectedImageIndex(index)} aria-label={id ? `Tampilkan foto ${index + 1}` : `Show photo ${index + 1}`} aria-current={index === selectedImageIndex ? "true" : undefined} className={`relative aspect-square overflow-hidden rounded-xl border border-[#001424] bg-[#001424] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff] ${index === selectedImageIndex ? "ring-2 ring-[#008eff]" : "hover:border-[#00314d]"}`}><span role="img" aria-label={image.alt ?? `${product.title} ${index + 1}`} className="absolute inset-0 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${image.key}")` }} /></button>)}</div> : null}
        {product.images.length > 0 && imageUrls.length === 0 ? <p className="mt-3 text-xs text-gray-400">{id ? "Foto tersimpan di penyimpanan produk. Domain publik R2 belum dikonfigurasi untuk menampilkannya." : "Product photos are stored, but the public R2 image domain is not configured yet."}</p> : null}
        {galleryOpen && selectedImage ? <dialog ref={galleryDialogRef} aria-label={id ? `Foto produk ${product.title}` : `Product photo ${product.title}`} className="fixed inset-0 m-0 flex h-dvh w-dvw max-h-none max-w-none items-center justify-center border-0 bg-black/90 p-4 text-white backdrop:bg-black/90 sm:p-8" onCancel={(event) => { event.preventDefault(); setGalleryOpen(false); }} onClick={(event) => { if (event.target === event.currentTarget) setGalleryOpen(false); }}>
          <button ref={closeGalleryButtonRef} type="button" onClick={() => setGalleryOpen(false)} aria-label={id ? "Tutup galeri" : "Close gallery"} className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-[#001424] text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff]"><X size={22} /></button>
          {imageUrls.length > 1 ? <button type="button" onClick={(event) => { event.stopPropagation(); moveImage(-1); }} aria-label={id ? "Foto sebelumnya" : "Previous photo"} className="absolute left-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-[#001424] text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff] sm:left-8"><ChevronLeft size={24} /></button> : null}
          <div role="img" aria-label={selectedImage.alt ?? product.title} className="h-full max-h-[86vh] w-full max-w-6xl bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${selectedImage.key}")` }} onClick={(event) => event.stopPropagation()} />
          {imageUrls.length > 1 ? <button type="button" onClick={(event) => { event.stopPropagation(); moveImage(1); }} aria-label={id ? "Foto berikutnya" : "Next photo"} className="absolute right-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-[#001424] text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008eff] sm:right-8"><ChevronRight size={24} /></button> : null}
          <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white">{selectedImageIndex + 1} / {imageUrls.length}</span>
        </dialog> : null}
      </div>
      <div className="flex flex-col">
        <div className="flex flex-wrap gap-2">
          {product.categoryName ? <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">{categoryName}</span> : null}
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">{product.condition === "new" ? (id ? "Baru" : "New") : product.condition === "used" ? (id ? "Bekas" : "Used") : "Refurbished"}</span>
        </div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">{product.title}</h1>
        <p className="mt-2 text-sm text-gray-500">{product.brandName ?? (product.attributes.make ? String(product.attributes.make) : categoryName)} · SKU {product.sku}</p>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><p className="text-3xl font-bold text-[#008fe8]">{price}</p><CurrencySwitcher /></div>
        <p className="mt-2 text-sm text-gray-500">{id ? "Harga mengikuti pilihan mata uang tampilan." : "Price follows your selected display currency."}</p>
        <div className="mt-7 rounded-2xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{id ? "Ketersediaan" : "Availability"}</p>
          <p className="mt-2 text-sm font-semibold">{product.stock > 0 ? (id ? `Stok tersedia: ${product.stock}` : `In stock: ${product.stock}`) : (id ? "Stok habis" : "Out of stock")}</p>
          <div className="my-4 border-t border-gray-100" />
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{id ? "Penjual" : "Seller"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold">{(product.storeType === "official" || (product.storeType === "partner" && product.storeVerified)) ? <Link href={`/stores/${product.storeSlug}`} className="text-sky-700 hover:underline">{product.storeName} ↗</Link> : product.storeName}</p>
            {product.storeType === "official" ? <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-700">EXGARASI Official</span> : product.storeType === "partner" && product.storeVerified ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">{id ? "Toko terverifikasi" : "Verified seller"}</span> : null}
          </div>
          {product.storeDescription ? <p className="mt-1 text-sm leading-6 text-gray-500">{product.storeDescription}</p> : null}
        </div>
        {!isVehicle ? <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4">
          <div><p className="text-sm font-semibold">{id ? "Jumlah" : "Quantity"}</p><p className="mt-1 text-xs text-gray-500">{id ? `Maksimal ${maxQuantity} per transaksi` : `Up to ${maxQuantity} per order`}</p></div>
          <div className="flex items-center gap-3 rounded-full border border-gray-200 px-2 py-1">
            <button type="button" aria-label={id ? "Kurangi jumlah" : "Decrease quantity"} disabled={quantity <= 1 || pendingAction !== null || product.stock < 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-9 w-9 place-items-center rounded-full bg-[#001424] text-lg text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c]">−</button>
            <output aria-live="polite" className="min-w-6 text-center text-sm font-bold">{quantity}</output>
            <button type="button" aria-label={id ? "Tambah jumlah" : "Increase quantity"} disabled={quantity >= maxQuantity || pendingAction !== null || product.stock < 1} onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))} className="grid h-9 w-9 place-items-center rounded-full bg-[#001424] text-lg text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c]">+</button>
          </div>
        </div> : null}
        {isVehicle ? (
          <section className="mt-7 rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-bold">{id ? "Spesifikasi kendaraan" : "Vehicle specifications"}</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              {([
                ["make", id ? "Merek" : "Make"],
                ["model", id ? "Model" : "Model"],
                ["year", id ? "Tahun" : "Year"],
                ["variant", id ? "Varian" : "Variant"],
                ["mileage_km", id ? "Kilometer" : "Mileage"],
                ["transmission", id ? "Transmisi" : "Transmission"],
                ["fuel_type", id ? "Bahan bakar" : "Fuel"],
                ["engine_capacity_cc", id ? "Kapasitas mesin" : "Engine capacity"],
                ["body_type", id ? "Tipe kendaraan" : "Body type"],
                ["location_city", id ? "Lokasi" : "Location"],
                ["document_status", id ? "Dokumen" : "Documents"],
              ] as const).filter(([key]) => product.attributes[key] !== undefined && product.attributes[key] !== null && String(product.attributes[key]).trim() !== "").map(([key, label]) => (
                <div key={key} className="border-b border-gray-100 pb-2">
                  <dt className="text-[11px] text-gray-500">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-gray-900">{String(product.attributes[key])}{key === "mileage_km" ? " km" : key === "engine_capacity_cc" ? " cc" : ""}</dd>
                </div>
              ))}
            </dl>
            {product.attributes.negotiable === true ? <p className="mt-4 inline-flex rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700">{id ? "Harga bisa dinegosiasikan" : "Price is negotiable"}</p> : null}
          </section>
        ) : null}
        {!isVehicle && productSpecifications.length > 0 ? <section className="mt-7 rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm font-bold">{id ? "Spesifikasi produk" : "Product specifications"}</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
            {productSpecifications.map(([key, label, value]) => <div key={key} className={`border-b border-gray-100 pb-2 ${key === "details" ? "col-span-2" : ""}`}>
              <dt className="text-[11px] text-gray-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-gray-900">{String(value)}</dd>
            </div>)}
          </dl>
        </section> : null}
        <h2 className="mt-8 text-sm font-bold">{id ? "Deskripsi produk" : "Product description"}</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-gray-600">{product.description || (id ? "Belum ada deskripsi produk." : "No product description yet.")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {isVehicle ? (
            whatsappUrl ? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#001424] px-7 py-3 text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id ? "Tanya penjual via WhatsApp" : "Ask seller on WhatsApp"}</a>
              : <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{id ? "Kontak WhatsApp penjual belum tersedia. Hubungi dukungan EXGARASI untuk bantuan." : "Seller WhatsApp contact is unavailable. Contact EXGARASI support for help."}</p>
          ) : <>
            <button type="button" onClick={() => void addToCart("cart")} disabled={pendingAction !== null || product.stock < 1} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#001424] px-7 py-3 text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">{pendingAction === "cart" ? (id ? "Menambahkan..." : "Adding...") : product.stock < 1 ? (id ? "Stok habis" : "Out of stock") : (id ? "Tambah ke keranjang" : "Add to cart")}</button>
            <button type="button" onClick={() => void addToCart("checkout")} disabled={pendingAction !== null || product.stock < 1} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#001424] px-7 py-3 text-sm font-bold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">{pendingAction === "checkout" ? (id ? "Menyiapkan checkout..." : "Preparing checkout...") : id ? "Beli sekarang" : "Buy now"}</button>
          </>}
          {!isVehicle && whatsappUrl ? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#001424] px-6 py-3 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id ? "Tanya via WhatsApp" : "Ask on WhatsApp"}</a> : null}
          <Link href="/catalog" className="inline-flex min-h-12 w-fit items-center rounded-full bg-[#001424] px-6 py-3 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id ? "Jelajahi produk lainnya" : "Browse more listings"}</Link>
        </div>
        {cartMessage ? <p role="status" aria-live="polite" className="mt-3 text-sm text-gray-600">{cartMessage} <Link href="/cart" className="ml-1 font-semibold text-sky-700 underline underline-offset-2">{id ? "Lihat keranjang" : "View cart"}</Link></p> : null}
      </div>
    </section>
  );
}
