"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type StoreOption = { id: string; name: string };
export type CatalogOption = { value: string; label: string };
type Values = { storeId: string; title: string; description: string; category: string; sku: string; condition: string; price: string; currency: string; stock: string; brand: string; details: string; series: string; model: string; year: string };

export function SellerCatalogProductForm({ stores, categories, brands }: { stores: StoreOption[]; categories: CatalogOption[]; brands: string[] }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ storeId: stores[0]?.id ?? "", title: "", description: "", category: categories[0]?.value ?? "", sku: "", condition: "new", price: "", currency: "IDR", stock: "1", brand: "", details: "", series: "", model: "", year: "" });
  const [images, setImages] = useState<File[]>([]);
  const [listingId, setListingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function field(key: keyof Values, label: string, type = "text", maxLength?: number) {
    return <label className="block text-xs font-semibold text-[#475467]">{label}<input type={type} required={key !== "description" && key !== "brand" && key !== "details" && key !== "series" && key !== "model" && key !== "year"} maxLength={maxLength} value={values[key]} onChange={(event) => setValues((old) => ({ ...old, [key]: event.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm outline-none focus:border-sky-500" /></label>;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess(false);
    try {
      let id = listingId;
      if (!id) {
        if (images.length < 1 || images.length > 5) throw new Error("Pilih 1–5 foto produk sebelum menyimpan.");
        const { category, ...product } = values;
        const response = await fetch("/api/seller/catalog-products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...product, categoryId: category }) });
        const result = await response.json() as { listingId?: string; error?: string };
        if (!response.ok || !result.listingId) throw new Error(result.error || "Gagal menyimpan produk.");
        id = result.listingId; setListingId(id);
      }
      if (images.length) {
        const form = new FormData(); form.set("listingId", id); images.forEach((file) => form.append("images", file));
        const response = await fetch(`/api/seller/listings/${id}/images`, { method: "POST", body: form });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error || "Produk tersimpan, tetapi foto belum terunggah. Kirim ulang foto.");
      }
      setSuccess(true); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan saat menyimpan produk."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="mt-8 space-y-7 rounded-3xl border border-[#e5eaf0] bg-white p-5 shadow-sm sm:p-8">
    <section><h2 className="text-sm font-bold">01 / Informasi produk</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="block text-xs font-semibold text-[#475467]">Toko<select value={values.storeId} onChange={(e) => setValues((v) => ({ ...v, storeId: e.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm">{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="block text-xs font-semibold text-[#475467]">Kategori aktif<select value={values.category} onChange={(e) => setValues((v) => ({ ...v, category: e.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm">{categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
      <div className="sm:col-span-2">{field("title", "Nama produk", "text", 180)}</div>
      {field("sku", "SKU (huruf, angka, titik, garis bawah, atau tanda hubung)", "text", 64)}
      <label className="block text-xs font-semibold text-[#475467]">Kondisi<select value={values.condition} onChange={(e) => setValues((v) => ({ ...v, condition: e.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm"><option value="new">Baru</option><option value="used">Bekas</option><option value="refurbished">Rekondisi</option></select></label>
      <label className="block text-xs font-semibold text-[#475467]">Merek (opsional)<select value={values.brand} onChange={(e) => setValues((v) => ({ ...v, brand: e.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm"><option value="">Tanpa merek</option>{brands.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>
      {field("series", "Seri", "text", 160)}{field("model", "Model", "text", 160)}{field("year", "Tahun", "text", 4)}
    </div><label className="mt-4 block text-xs font-semibold text-[#475467]">Deskripsi<textarea value={values.description} maxLength={5000} onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))} rows={4} className="mt-1.5 w-full rounded-xl border border-[#d0d5dd] p-3 text-sm" /></label><label className="mt-4 block text-xs font-semibold text-[#475467]">Detail tambahan<textarea value={values.details} maxLength={5000} onChange={(e) => setValues((v) => ({ ...v, details: e.target.value }))} rows={3} className="mt-1.5 w-full rounded-xl border border-[#d0d5dd] p-3 text-sm" /></label></section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">02 / Harga dan stok</h2><div className="mt-4 grid gap-4 sm:grid-cols-3">{field("price", "Harga", "text", 18)}<label className="block text-xs font-semibold text-[#475467]">Mata uang<select value={values.currency} onChange={(e) => setValues((v) => ({ ...v, currency: e.target.value }))} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm"><option>IDR</option><option>USD</option></select></label>{field("stock", "Stok fisik", "number")}</div></section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">03 / Foto produk</h2><input type="file" accept="image/jpeg,image/png,image/webp" multiple required={!listingId} onChange={(e) => setImages(Array.from(e.target.files ?? []).slice(0, 5))} className="mt-4 block w-full rounded-xl border border-[#d0d5dd] p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary file:text-white file:px-3 file:py-2"/><p className="mt-2 text-xs text-gray-500">JPG, PNG, atau WebP; 1–5 foto, maksimal 8 MB per foto.</p></section>
    <div className="rounded-2xl bg-[#f4f8fc] p-4 text-xs leading-5 text-[#667085]">Produk baru masuk sebagai draft. Admin harus menyetujui produk sebelum tampil kepada pelanggan.</div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}{success && <p role="status" className="text-sm font-semibold text-emerald-700">Produk tersimpan dan menunggu moderasi.</p>}
    <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy || success || images.length > 5 || (!listingId && images.length === 0)} className="rounded-full bg-brand-primary px-7 py-3.5 text-sm font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{busy ? "Menyimpan..." : listingId ? "Unggah foto lagi" : "Simpan sebagai draft"}</button><Link href="/seller/listings" className="rounded-full bg-brand-primary px-7 py-3.5 text-sm font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Batal</Link></div>
  </form>;
}
