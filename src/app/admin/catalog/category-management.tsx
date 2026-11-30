"use client";

import { useEffect, useMemo, useState } from "react";

type Category = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  vertical: string;
  sort_order: number;
  is_active: boolean;
  product_count: number;
};

const ROOT_SLUGS = new Set([
  "catalog-diecast", "catalog-spare-parts", "catalog-aksesori-otomotif",
  "catalog-rc-hobby", "catalog-apparel-lifestyle", "catalog-lainnya",
]);
const emptyForm = { id: "", name: "", slug: "", parentId: "", sortOrder: "0", isActive: true };

export function AdminCategoryManagement() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const parents = useMemo(() => categories.filter((item) => !item.parent_id && ROOT_SLUGS.has(item.slug)), [categories]);

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/categories", { cache: "no-store" });
      const data = await response.json() as { categories?: Category[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Kategori gagal dimuat.");
      setCategories(data.categories ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kategori gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void Promise.resolve().then(load); }, []);

  function edit(item: Category) {
    setForm({
      id: item.id, name: item.name, slug: item.slug, parentId: item.parent_id ?? "",
      sortOrder: String(item.sort_order), isActive: item.is_active,
    });
    setMessage("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/categories", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          name: form.name, slug: form.slug, parentId: form.parentId || null,
          sortOrder: Number(form.sortOrder), isActive: form.isActive,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Kategori gagal disimpan.");
      setForm(emptyForm);
      setMessage("Kategori berhasil disimpan.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kategori gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: Category) {
    if (!window.confirm(`Hapus kategori "${item.name}"? Kategori yang masih memiliki produk atau subkategori tidak dapat dihapus.`)) return;
    setMessage("");
    try {
      const response = await fetch("/api/admin/categories", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Kategori gagal dihapus.");
      if (form.id === item.id) setForm(emptyForm);
      setMessage("Kategori berhasil dihapus.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kategori gagal dihapus.");
    }
  }

  async function toggle(item: Category) {
    try {
      const response = await fetch("/api/admin/categories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id, name: item.name, slug: item.slug, parentId: item.parent_id,
          sortOrder: item.sort_order, isActive: !item.is_active,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Status kategori gagal diubah.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Status kategori gagal diubah.");
    }
  }

  return (
    <section className="mt-7 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Pengelolaan kategori</h2><p className="mt-1 text-xs text-gray-500">Kelola kategori utama dan subkategori marketplace.</p></div>
        <button type="button" onClick={() => { setForm(emptyForm); setMessage(""); }} className="rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold hover:border-sky-500">Kategori baru</button>
      </div>
      <form onSubmit={save} className="mt-5 grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-600">Nama kategori<input required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm((old) => ({ ...old, name: e.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm" /></label>
        <label className="text-xs font-semibold text-gray-600">Slug<input required value={form.slug} onChange={(e) => setForm((old) => ({ ...old, slug: e.target.value }))} placeholder="contoh: diecast-mobil" className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm" /></label>
        <label className="text-xs font-semibold text-gray-600">Kategori induk<select value={form.parentId} onChange={(e) => setForm((old) => ({ ...old, parentId: e.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"><option value="">Kategori utama</option>{parents.filter((item) => item.id !== form.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-xs font-semibold text-gray-600">Urutan<input type="number" min={0} max={10000} required value={form.sortOrder} onChange={(e) => setForm((old) => ({ ...old, sortOrder: e.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm" /></label>
        {form.id ? <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 sm:col-span-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm((old) => ({ ...old, isActive: e.target.checked }))} />Kategori aktif</label> : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="submit" disabled={saving} className="rounded-full bg-[#111318] px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? "Menyimpan..." : form.id ? "Simpan perubahan" : "Tambah kategori"}</button>{form.id ? <button type="button" onClick={() => setForm(emptyForm)} className="rounded-full border border-gray-300 px-5 py-2.5 text-xs font-semibold">Batal edit</button> : null}</div>
      </form>
      {message ? <p role="status" className="mt-3 text-xs text-sky-700">{message}</p> : null}
      {loading ? <p className="py-8 text-center text-sm text-gray-500">Memuat kategori...</p> : (
        <div className="mt-5 space-y-4">
          {parents.map((parent) => (
            <div key={parent.id} className="rounded-xl border border-gray-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold">{parent.name} <span className="ml-1 text-xs font-normal text-gray-400">/{parent.slug}</span></p><p className="mt-1 text-xs text-gray-500">{parent.product_count} produk · {parent.is_active ? "Aktif" : "Nonaktif"}</p></div>
                <div className="flex flex-wrap gap-2"><span className="text-[11px] text-gray-400">Kategori utama tetap</span><button type="button" onClick={() => void toggle(parent)} className="text-xs font-semibold text-gray-600">{parent.is_active ? "Nonaktifkan" : "Aktifkan"}</button></div>
              </div>
              <div className="mt-3 space-y-2 border-l-2 border-gray-100 pl-4">
                {categories.filter((item) => item.parent_id === parent.id).map((child) => (
                  <div key={child.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                    <div><p className="text-sm font-medium">{child.name} <span className="text-xs font-normal text-gray-400">/{child.slug}</span></p><p className="text-[11px] text-gray-500">{child.product_count} produk · {child.is_active ? "Aktif" : "Nonaktif"}</p></div>
                    <div className="flex gap-3"><button type="button" onClick={() => edit(child)} className="text-xs font-semibold text-sky-700">Edit</button><button type="button" onClick={() => void toggle(child)} className="text-xs font-semibold text-gray-600">{child.is_active ? "Nonaktifkan" : "Aktifkan"}</button><button type="button" onClick={() => void remove(child)} className="text-xs font-semibold text-rose-600">Hapus</button></div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!parents.length ? <p className="py-6 text-center text-sm text-gray-500">Belum ada kategori.</p> : null}
        </div>
      )}
    </section>
  );
}
