"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Category = { id: string; name: string; parent_id: string | null; root_slug: string };

export function AdminProductForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingListingId, setPendingListingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sku, setSku] = useState("");
  const [title, setTitle] = useState("");
  const [brand, setBrand] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [condition, setCondition] = useState("new");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [description, setDescription] = useState("");
  const [scale, setScale] = useState("1:64");
  const [series, setSeries] = useState("");
  const [modelYear, setModelYear] = useState("");
  const [color, setColor] = useState("");
  const [manufacturerCode, setManufacturerCode] = useState("");
  const [images, setImages] = useState<FileList | null>(null);
  const selectedCategory = categories.find((category) => category.id === categoryId);
  const productTypeByRoot: Record<string, string> = {
    "catalog-diecast": "diecast",
    "catalog-spare-parts": "parts",
    "catalog-aksesori-otomotif": "accessory",
    "catalog-apparel-lifestyle": "lifestyle",
  };
  const productType = selectedCategory ? productTypeByRoot[selectedCategory.root_slug] ?? "other" : "other";
  const productTypeLabels: Record<string, string> = {
    diecast: "Diecast", parts: "Spare part", accessory: "Aksesori", lifestyle: "Lifestyle", other: "Lainnya",
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (!images || images.length < 1 || images.length > 5) {
        throw new Error("Pilih 1–5 foto produk sebelum menyimpan.");
      }
      let listingId = pendingListingId;
      if (!listingId) {
        const created = await fetch("/api/admin/catalog", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku, title, brand, categoryId, productType, condition,
            price, stock, description, scale, series, modelYear, color, manufacturerCode,
          }),
        });
        const payload = await created.json().catch(() => null);
        if (!created.ok || !payload?.listing?.listing_id) {
          throw new Error(payload?.error || "Produk gagal dibuat.");
        }
        listingId = payload.listing.listing_id as string;
        setPendingListingId(listingId);
      }

      const form = new FormData();
      form.append("listingId", listingId);
      Array.from(images).forEach(file => form.append("images", file));
      const uploaded = await fetch("/api/seller/listings/" + listingId + "/images", {
        method: "POST",
        body: form,
      });
      const uploadPayload = await uploaded.json().catch(() => null);
      if (!uploaded.ok) throw new Error(uploadPayload?.error || "Foto gagal diunggah. Draft tersimpan; coba unggah kembali.");

      const reviewed = await fetch("/api/admin/catalog/" + listingId + "/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approved", note: "" }),
      });
      const reviewPayload = await reviewed.json().catch(() => null);
      if (!reviewed.ok) throw new Error(reviewPayload?.error || "Produk tersimpan, tetapi belum berhasil diterbitkan.");

      setSuccess("Produk berhasil disimpan dan diterbitkan di katalog EXGARASI.");
      setPendingListingId("");
      setSku(""); setTitle(""); setBrand(""); setPrice(""); setStock("1"); setDescription("");
      setSeries(""); setModelYear(""); setColor(""); setManufacturerCode(""); setImages(null);
      const fileInput = document.getElementById("official-product-images") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Terjadi kesalahan saat menyimpan produk.");
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-sm text-gray-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";
  const label = "block text-xs font-semibold text-gray-700";

  return <section className="mt-6 rounded-2xl border border-sky-100 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold text-gray-950">EXGARASI Official</h2><p className="mt-1 text-xs text-gray-500">Tambah produk resmi ke katalog marketplace.</p></div>
      <button type="button" onClick={() => setOpen(value => !value)} className="rounded-xl bg-gray-950 px-4 py-3 text-sm font-bold text-white">{open ? "Tutup form" : "Tambah produk"}</button>
    </div>
    {open ? <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
      <label className={label}>SKU (EXGM-H0A–H9Z)
        <input required pattern="EXGM-H[0-9][A-Z]" value={sku} onChange={e => setSku(e.target.value.toUpperCase())} placeholder="EXGM-H0A" className={field}/>
      </label>
      <label className={label}>Nama produk
        <input required minLength={3} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} placeholder="Hot Wheels BMW M3" className={field}/>
      </label>
      <label className={label}>Merek
        <input maxLength={80} value={brand} onChange={e => setBrand(e.target.value)} placeholder="Hot Wheels" className={field}/>
      </label>
      <label className={label}>Kategori
        <select required value={categoryId} onChange={e => setCategoryId(e.target.value)} className={field}>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>
      <label className={label}>Jenis produk (otomatis sesuai kategori)
        <select value={productType} disabled className={field + " disabled:bg-gray-100 disabled:text-gray-600"}>
          <option value={productType}>{productTypeLabels[productType]}</option>
        </select>
      </label>
      <label className={label}>Kondisi
        <select value={condition} onChange={e => setCondition(e.target.value)} className={field}>
          <option value="new">Baru</option><option value="used">Bekas</option><option value="refurbished">Refurbished</option>
        </select>
      </label>
      <label className={label}>Harga
        <input required type="number" min="1" step="1" value={price} onChange={e => setPrice(e.target.value)} placeholder="150000" className={field}/>
      </label>
      <label className={label}>Stok
        <input required type="number" min="0" max="100000" step="1" value={stock} onChange={e => setStock(e.target.value)} className={field}/>
      </label>
      {productType === "diecast" ? <>
        <label className={label}>Skala
          <input value={scale} onChange={e => setScale(e.target.value)} placeholder="1:64" className={field}/>
        </label>
        <label className={label}>Seri
          <input value={series} onChange={e => setSeries(e.target.value)} placeholder="Boulevard / Premium" className={field}/>
        </label>
        <label className={label}>Tahun model
          <input type="number" min="1900" max="2100" value={modelYear} onChange={e => setModelYear(e.target.value)} placeholder="2024" className={field}/>
        </label>
        <label className={label}>Warna
          <input value={color} onChange={e => setColor(e.target.value)} placeholder="Gloss black" className={field}/>
        </label>
        <label className={label}>Kode pabrikan
          <input value={manufacturerCode} onChange={e => setManufacturerCode(e.target.value)} placeholder="HKGxx" className={field}/>
        </label>
      </> : null}
      <label className={label}>Foto produk (1–5 foto, JPG/PNG/WebP, maks. 8 MB/foto)
        <input id="official-product-images" required type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => setImages(e.target.files)} className={field}/>
      </label>
      <label className={`${label} sm:col-span-2`}>Deskripsi
        <textarea maxLength={5000} rows={4} value={description} onChange={e => setDescription(e.target.value)} className={field}/>
      </label>
      {error ? <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{error}</p> : null}
      {success ? <p role="status" className="text-sm text-emerald-700 sm:col-span-2">{success}</p> : null}
      <button disabled={busy || categories.length===0} type="submit" className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{busy ? "Menyimpan produk…" : "Simpan & terbitkan produk"}</button>
      {categories.length===0 ? <p className="text-xs text-rose-700 sm:col-span-2">Kategori aktif belum tersedia. Produk belum dapat dibuat.</p> : null}
    </form> : null}
  </section>;
}
