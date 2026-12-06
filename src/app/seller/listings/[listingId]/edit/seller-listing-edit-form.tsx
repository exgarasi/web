"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Listing = {
  id: string; sellerSku: string; title: string; description: string; condition: string;
  priceAmount: string; currency: string; stock: number; reservedStock: number; imageCount: number;
};

export function SellerListingEditForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [values, setValues] = useState({ sellerSku: listing.sellerSku, title: listing.title,
    description: listing.description, condition: listing.condition, priceAmount: listing.priceAmount, stock: String(listing.stock) });
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function change(field: keyof typeof values, value: string) { setValues((current) => ({ ...current, [field]: value })); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/seller/listings/${listing.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Perubahan produk gagal disimpan.");
      setNotice("Perubahan produk tersimpan.");
      if (images.length) {
        const body = new FormData(); body.set("listingId", listing.id); images.forEach((file) => body.append("images", file));
        const imageResponse = await fetch(`/api/seller/listings/${listing.id}/images`, { method: "POST", body });
        const imageData = await imageResponse.json() as { error?: string; uploaded?: number };
        if (!imageResponse.ok) throw new Error(`Produk sudah tersimpan, tetapi foto belum terunggah: ${imageData.error || "coba unggah kembali."}`);
        setNotice(`Perubahan tersimpan dan ${imageData.uploaded ?? images.length} foto ditambahkan.`);
        setImages([]);
      }
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan saat menyimpan produk."); }
    finally { setBusy(false); }
  }

  const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm";
  return <form onSubmit={submit} className="mt-7 space-y-6 rounded-3xl border border-[#e5eaf0] bg-white p-5 shadow-sm sm:p-8">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-xs font-semibold text-gray-600">SKU<input required maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,63}" value={values.sellerSku} onChange={(e) => change("sellerSku", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600">Kondisi<select value={values.condition} onChange={(e) => change("condition", e.target.value)} className={inputClass}><option value="new">Baru</option><option value="used">Bekas</option><option value="refurbished">Rekondisi</option></select></label>
      <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Nama produk<input required minLength={5} maxLength={160} value={values.title} onChange={(e) => change("title", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Deskripsi<textarea maxLength={5000} rows={5} value={values.description} onChange={(e) => change("description", e.target.value)} className="mt-1.5 w-full rounded-xl border border-[#d0d5dd] p-3 text-sm" /></label>
      <label className="text-xs font-semibold text-gray-600">Harga ({listing.currency})<input required inputMode="numeric" pattern="[1-9][0-9]{0,18}" value={values.priceAmount} onChange={(e) => change("priceAmount", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600">Stok fisik<input required type="number" min={Math.max(1, listing.reservedStock)} max={100000} step={1} value={values.stock} onChange={(e) => change("stock", e.target.value)} className={inputClass} /><span className="mt-1 block font-normal text-gray-500">{listing.reservedStock} unit sedang dipesan; stok tidak boleh di bawah jumlah itu.</span></label>
    </div>
    <section className="border-t border-gray-100 pt-5">
      <h2 className="text-sm font-bold">Tambah foto produk</h2>
      <p className="mt-1 text-xs text-gray-500">Saat ini {listing.imageCount} dari 5 foto. Foto baru ditambahkan ke galeri.</p>
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setImages(Array.from(e.target.files ?? []).slice(0, Math.max(0, 5 - listing.imageCount)))} className="mt-3 block w-full rounded-xl border border-[#d0d5dd] p-3 text-sm" />
      <p className="mt-1 text-xs text-gray-500">JPG, PNG, atau WebP; maksimal 8 MB per foto dan 20 MB per unggahan.</p>
    </section>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy || images.length + listing.imageCount > 5} className="rounded-full bg-[#111318] px-7 py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Menyimpan…" : "Simpan perubahan"}</button><Link href="/seller/listings" className="rounded-full border border-[#d0d5dd] px-7 py-3.5 text-sm font-semibold text-[#344054]">Batal</Link></div>
  </form>;
}
