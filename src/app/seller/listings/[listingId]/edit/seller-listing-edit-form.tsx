"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { classifySellerImageUploadOutcome, validateSellerImageSelection } from "@/lib/seller-image-upload";

type Listing = {
  id: string; sellerSku: string; title: string; description: string; condition: string;
  priceAmount: string; currency: string; stock: number; reservedStock: number; imageCount: number;
  existingImages: Array<{ url: string; alt: string }>;
};

export function SellerListingEditForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [values, setValues] = useState({ sellerSku: listing.sellerSku, title: listing.title,
    description: listing.description, condition: listing.condition, priceAmount: listing.priceAmount, stock: String(listing.stock) });
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState<"listing" | "images" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploadOutcomeUnknown, setUploadOutcomeUnknown] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);

  function change(field: keyof typeof values, value: string) { setValues((current) => ({ ...current, [field]: value })); }

  function beginAction(action: "listing" | "images") {
    setBusy(action); setError(""); setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); beginAction("listing");
    try {
      const response = await fetch(`/api/seller/listings/${listing.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Perubahan produk gagal disimpan.");
      setNotice("Perubahan produk tersimpan.");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan saat menyimpan produk."); }
    finally { setBusy(null); }
  }

  async function uploadImages() {
    if (uploadOutcomeUnknown) return;
    const selectionError = validateSellerImageSelection(images, listing.imageCount);
    if (selectionError) { setError(selectionError); setNotice(""); return; }
    if (!images.length) { setError("Pilih foto yang akan ditambahkan."); setNotice(""); return; }

    beginAction("images");
    try {
      const body = new FormData(); body.set("listingId", listing.id); images.forEach((file) => body.append("images", file));
      let response: Response;
      try {
        response = await fetch(`/api/seller/listings/${listing.id}/images`, { method: "POST", body });
      } catch {
        setImages([]);
        if (imageInput.current) imageInput.current.value = "";
        setUploadOutcomeUnknown(true);
        setError("Hasil unggah belum terkonfirmasi. Muat ulang halaman, periksa galeri foto tersimpan, lalu pilih ulang hanya jika fotonya belum ada.");
        return;
      }

      let data: { error?: string; uploaded?: number };
      try { data = await response.json() as { error?: string; uploaded?: number }; }
      catch {
        setImages([]);
        if (imageInput.current) imageInput.current.value = "";
        setUploadOutcomeUnknown(true);
        setError("Respons unggah tidak terbaca, sehingga hasilnya belum terkonfirmasi. Muat ulang halaman dan periksa galeri sebelum unggah ulang.");
        return;
      }

      const outcome = classifySellerImageUploadOutcome({
        status: response.status, bodyParsed: true, ok: response.ok, uploaded: data.uploaded, error: data.error,
      });
      if (outcome.kind === "unknown") {
        setImages([]);
        if (imageInput.current) imageInput.current.value = "";
        setUploadOutcomeUnknown(true);
        setError("Hasil unggah belum terkonfirmasi. Muat ulang halaman dan periksa galeri sebelum unggah ulang.");
        return;
      }
      if (outcome.kind === "failure") throw new Error(outcome.message);
      setNotice(`${outcome.uploaded || images.length} foto berhasil ditambahkan.`);
      setImages([]);
      if (imageInput.current) imageInput.current.value = "";
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Foto gagal diunggah. Pilihan foto tetap tersedia untuk dicoba lagi."); }
    finally { setBusy(null); }
  }

  const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm";
  return <form onSubmit={submit} className="mt-7 space-y-6 rounded-3xl border border-[#e5eaf0] bg-white p-5 shadow-sm sm:p-8">
    <fieldset disabled={busy !== null} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
      <label className="text-xs font-semibold text-gray-600">SKU<input required maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,63}" value={values.sellerSku} onChange={(e) => change("sellerSku", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600">Kondisi<select value={values.condition} onChange={(e) => change("condition", e.target.value)} className={inputClass}><option value="new">Baru</option><option value="used">Bekas</option><option value="refurbished">Rekondisi</option></select></label>
      <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Nama produk<input required minLength={5} maxLength={160} value={values.title} onChange={(e) => change("title", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Deskripsi<textarea maxLength={5000} rows={5} value={values.description} onChange={(e) => change("description", e.target.value)} className="mt-1.5 w-full rounded-xl border border-[#d0d5dd] p-3 text-sm" /></label>
      <label className="text-xs font-semibold text-gray-600">Harga ({listing.currency})<input required inputMode="numeric" pattern="[1-9][0-9]{0,18}" value={values.priceAmount} onChange={(e) => change("priceAmount", e.target.value)} className={inputClass} /></label>
      <label className="text-xs font-semibold text-gray-600">Stok fisik<input required type="number" min={Math.max(1, listing.reservedStock)} max={100000} step={1} value={values.stock} onChange={(e) => change("stock", e.target.value)} className={inputClass} /><span className="mt-1 block font-normal text-gray-500">{listing.reservedStock} unit sedang dipesan; stok tidak boleh di bawah jumlah itu.</span></label>
    </fieldset>
    <section className="border-t border-gray-100 pt-5">
      <h2 className="text-sm font-bold">Tambah foto produk</h2>
      <p className="mt-1 text-xs text-gray-500">Saat ini {listing.imageCount} dari 5 foto. Foto baru ditambahkan ke galeri.</p>
      {listing.existingImages.length > 0 && <div className="mt-3 rounded-xl border border-gray-200 p-3">
        <p className="text-xs font-semibold text-gray-700">Foto yang sudah tersimpan</p>
        <ul className="mt-2 flex flex-wrap gap-2">{listing.existingImages.map((image, index) => <li key={`${image.url}-${index}`}>
          <a href={image.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-3 text-xs font-semibold !text-white underline transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Lihat foto {index + 1}: {image.alt}</a>
        </li>)}</ul>
      </div>}
      {listing.imageCount > listing.existingImages.length && <p className="mt-2 text-xs text-amber-800">Pratinjau {listing.imageCount - listing.existingImages.length} foto belum tersedia di browser ini; jumlah galeri mengikuti catatan server.</p>}
      <input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy !== null || uploadOutcomeUnknown || listing.imageCount >= 5} onChange={(e) => {
        const selected = Array.from(e.target.files ?? []);
        const selectionError = validateSellerImageSelection(selected, listing.imageCount);
        if (selectionError) { setImages([]); setError(selectionError); setNotice(""); e.currentTarget.value = ""; return; }
        setError(""); setNotice(""); setImages(selected);
      }} className="mt-3 block w-full rounded-xl border border-[#d0d5dd] p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary file:text-white file:px-3 file:py-2 disabled:bg-gray-100" />
      <p className="mt-1 text-xs text-gray-500">JPG, PNG, atau WebP; maksimal 8 MB per foto dan 20 MB per unggahan. Server tetap memeriksa isi dan ukuran file.</p>
      {images.length > 0 && <div className="mt-3 rounded-xl bg-gray-50 p-3 text-xs text-gray-700" aria-live="polite">
        <p className="font-semibold">{images.length} foto siap diunggah</p>
        <ul className="mt-1 space-y-1">{images.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className="break-all">{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</li>)}</ul>
      </div>}
      {uploadOutcomeUnknown && <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">Muat ulang &amp; periksa galeri</button>}
    </section>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <button type="submit" disabled={busy !== null} className="rounded-full bg-brand-primary px-7 py-3.5 text-sm font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{busy === "listing" ? "Menyimpan produk…" : "Simpan perubahan"}</button>
      <button type="button" onClick={uploadImages} disabled={busy !== null || uploadOutcomeUnknown || images.length === 0 || listing.imageCount >= 5} className="rounded-full bg-brand-primary px-7 py-3.5 text-sm font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{busy === "images" ? "Mengunggah foto…" : "Unggah foto terpilih"}</button>
      <Link href="/seller/listings" aria-disabled={busy !== null} className={`rounded-full bg-brand-primary px-7 py-3.5 text-center text-sm font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] ${busy !== null ? "pointer-events-none" : ""}`}>Batal</Link>
    </div>
  </form>;
}
