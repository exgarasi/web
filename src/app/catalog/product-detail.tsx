"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CurrencySwitcher, useLocale } from "@/components/locale-provider";
import { buildProductWhatsAppHref } from "@/lib/product-whatsapp";

type Product = {
  id: string; sku: string; title: string; description: string | null;
  priceAmount: number; currency: string; condition: string; productType: string;
  categoryName: string | null; brandName: string | null; storeName: string;
  storeDescription: string | null; sellerPhone?: string | null; stock: number;
  images: { key: string; alt: string | null }[];
  attributes: Record<string, unknown>;
};

export function ProductDetail({ product }: { product: Product }) {
  const { formatAmount, locale } = useLocale();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const id = locale === "id";
  const isVehicle = ["cars", "motorcycles", "bicycles", "scooters"].includes(product.productType);
  const categoryLabels: Record<string,[string,string]> = { Mobil:["Mobil","Cars"], Motor:["Motor","Motorcycles"], Sepeda:["Sepeda","Bicycles"], Skuter:["Skuter","Scooters"], Diecast:["Diecast","Diecast"], "Suku Cadang":["Suku Cadang","Parts"], "Aksesori Otomotif":["Aksesori Otomotif","Automotive accessories"] };
  const categoryName = product.categoryName ? (categoryLabels[product.categoryName]?.[id?0:1] ?? product.categoryName) : (product.attributes.make ? String(product.attributes.make) : ({cars:id?"Mobil":"Cars",motorcycles:id?"Motor":"Motorcycles",bicycles:id?"Sepeda":"Bicycles",scooters:id?"Skuter":"Scooters"} as Record<string,string>)[product.productType] ?? product.productType);
  const imageUrls = product.images.filter((image) => /^https?:\/\//i.test(image.key));
  async function addToCart() {
    setAdding(true);
    setCartMessage("");
    try {
      const response = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: product.id, quantity: 1 }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push(`/sign-in?callbackURL=${encodeURIComponent(`/catalog/${product.id}`)}`);
        return;
      }
      if (!response.ok) throw new Error(data.error || (id ? "Gagal menambahkan produk ke keranjang." : "Could not add listing to cart."));
      setCartMessage(id ? "Produk berhasil ditambahkan ke keranjang." : "Listing added to your cart.");
    } catch (error) {
      setCartMessage(error instanceof Error ? error.message : id ? "Terjadi kesalahan. Silakan coba lagi." : "Something went wrong. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  const price = formatAmount(product.priceAmount, product.currency);
  const productUrl = new URL(`/catalog/${product.id}`, process.env.NEXT_PUBLIC_APP_URL || "https://exgarasi.id").toString();
  const whatsappHref = buildProductWhatsAppHref({
    phone: product.sellerPhone,
    storeName: product.storeName,
    productName: product.title,
    productUrl,
    locale: id ? "id" : "en",
  });

  return (
    <section className="mx-auto grid max-w-7xl gap-8 px-5 py-8 md:grid-cols-2 md:py-14">
      <div>
        <div className="relative grid aspect-square place-items-center overflow-hidden rounded-3xl border border-gray-200 bg-gradient-to-br from-gray-100 to-gray-200">
          {imageUrls[selectedImageIndex] ? (
            <div role="img" aria-label={imageUrls[selectedImageIndex].alt ?? product.title} className="h-full w-full bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${imageUrls[selectedImageIndex].key}")` }} />
          ) : <span className="text-6xl font-black tracking-[.2em] text-gray-300">EXGARASI</span>}
          {imageUrls.length > 1 ? (
            <>
              <button type="button" aria-label={id ? "Foto sebelumnya" : "Previous photo"} onClick={() => setSelectedImageIndex((current) => (current - 1 + imageUrls.length) % imageUrls.length)} className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-white/90 text-xl shadow-sm hover:bg-white">‹</button>
              <button type="button" aria-label={id ? "Foto berikutnya" : "Next photo"} onClick={() => setSelectedImageIndex((current) => (current + 1) % imageUrls.length)} className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-white/90 text-xl shadow-sm hover:bg-white">›</button>
              <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">{selectedImageIndex + 1} / {imageUrls.length}</span>
            </>
          ) : null}
        </div>
        {imageUrls.length > 1 ? (
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1" aria-label={id ? "Galeri foto produk" : "Product photo gallery"}>
            {imageUrls.map((image, index) => (
              <button key={image.key} type="button" aria-label={id ? `Tampilkan foto ${index + 1}` : `Show photo ${index + 1}`} aria-pressed={selectedImageIndex === index} onClick={() => setSelectedImageIndex(index)} className={`h-20 w-20 shrink-0 rounded-xl border-2 bg-contain bg-center bg-no-repeat transition ${selectedImageIndex === index ? "border-sky-500 ring-2 ring-sky-100" : "border-gray-200 hover:border-gray-400"}`} style={{ backgroundImage: `url("${image.key}")` }} />
            ))}
          </div>
        ) : null}
        {product.images.length > 0 && imageUrls.length === 0 ? <p className="mt-3 text-xs text-gray-400">{id ? "Foto tersimpan di penyimpanan produk. Domain publik R2 belum dikonfigurasi untuk menampilkannya." : "Product photos are stored, but the public R2 image domain is not configured yet."}</p> : null}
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
          <p className="mt-2 text-sm font-semibold">{product.stock > 0 ? (isVehicle ? (id ? "Tersedia · hubungi Seller" : "Available · contact seller") : (id ? `Stok tersedia: ${product.stock}` : `In stock: ${product.stock}`)) : (id ? "Tidak tersedia" : "Unavailable")}</p>
          <div className="my-4 border-t border-gray-100" />
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{id ? "Penjual" : "Seller"}</p>
          <p className="mt-2 text-sm font-semibold">{product.storeName}</p>
          {product.storeDescription ? <p className="mt-1 text-sm leading-6 text-gray-500">{product.storeDescription}</p> : null}
        </div>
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
        <h2 className="mt-8 text-sm font-bold">{id ? "Deskripsi produk" : "Product description"}</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-gray-600">{product.description || (id ? "Belum ada deskripsi produk." : "No product description yet.")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {!isVehicle ? (
            <button type="button" onClick={addToCart} disabled={adding || product.stock < 1} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#168cf0] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#006fc7] disabled:cursor-not-allowed disabled:bg-gray-300">{adding ? (id ? "Menambahkan..." : "Adding...") : product.stock < 1 ? (id ? "Stok habis" : "Out of stock") : (id ? "Tambah ke keranjang" : "Add to cart")}</button>
          ) : null}
          <Link href="/catalog" className="inline-flex min-h-12 w-fit items-center rounded-full border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-800 hover:border-sky-500 hover:text-sky-600">{id ? "Jelajahi produk lainnya" : "Browse more listings"}</Link>
        </div>
        {whatsappHref ? (
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-12 w-fit items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-3 text-sm font-bold text-gray-900 transition hover:border-[#25D366] hover:text-[#128C4A]">
            <span aria-hidden="true">◉</span>{id ? "Tanya via WhatsApp" : "Ask on WhatsApp"}
          </a>
        ) : null}
        {isVehicle ? <p className="mt-3 text-xs leading-5 text-gray-500">{id ? "Transaksi kendaraan dilakukan langsung antara pembeli dan Seller. Listing kendaraan tidak menggunakan cart, checkout, pembayaran marketplace, atau komisi marketplace." : "Vehicle transactions are handled directly between buyer and seller. Vehicle listings do not use marketplace cart, checkout, marketplace payments, or marketplace commission."}</p> : null}
        {cartMessage ? <p role="status" aria-live="polite" className="mt-3 text-sm text-gray-600">{cartMessage}</p> : null}
      </div>
    </section>
  );
}
