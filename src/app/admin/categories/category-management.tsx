"use client";

import { useMemo, useState } from "react";
import { toCategorySlug } from "@/lib/admin-category-input";

export type AdminCategory = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  vertical: string;
  sort_order: number;
  is_active: boolean;
  product_count: number;
};

type FormState = {
  id: string;
  name: string;
  slug: string;
  parentId: string;
  sortOrder: string;
  isActive: boolean;
};

const emptyForm: FormState = { id: "", name: "", slug: "", parentId: "", sortOrder: "0", isActive: true };
const isCatalogRoot = (category: AdminCategory) => category.parent_id === null && category.slug.startsWith("catalog-");

export function AdminCategoryManagement({ initialCategories, canWrite }: {
  initialCategories: AdminCategory[];
  canWrite: boolean;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  const roots = useMemo(() => categories.filter(isCatalogRoot).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)), [categories]);
  const rootIds = useMemo(() => new Set(roots.map((item) => item.id)), [roots]);
  const managedIds = useMemo(() => new Set(categories.filter((item) => isCatalogRoot(item) || (item.parent_id && rootIds.has(item.parent_id))).map((item) => item.id)), [categories, rootIds]);
  const legacy = useMemo(() => categories.filter((item) => !managedIds.has(item.id)), [categories, managedIds]);

  async function reload() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/categories", { cache: "no-store" });
      const result = await response.json() as { categories?: AdminCategory[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Kategori tidak dapat dimuat.");
      setCategories(Array.isArray(result.categories) ? result.categories : []);
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kategori tidak dapat dimuat.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  function startCreate() {
    setForm(emptyForm);
    setSlugEdited(false);
    setEditing(true);
    setError("");
    setMessage("");
  }

  function startEdit(category: AdminCategory) {
    setForm({
      id: category.id,
      name: category.name,
      slug: category.slug,
      parentId: category.parent_id ?? "",
      sortOrder: String(category.sort_order),
      isActive: category.is_active,
    });
    setSlugEdited(true);
    setEditing(true);
    setError("");
    setMessage("");
  }

  function cancelEdit() {
    setEditing(false);
    setForm(emptyForm);
    setSlugEdited(false);
    setError("");
  }

  function updateName(name: string) {
    setForm((current) => ({
      ...current,
      name,
      ...(!current.id && !slugEdited
        ? { slug: current.parentId ? toCategorySlug(name) : `catalog-${toCategorySlug(name)}` }
        : {}),
    }));
  }

  function updateParent(parentId: string) {
    setForm((current) => ({
      ...current,
      parentId,
      ...(!current.id && !slugEdited
        ? { slug: parentId ? toCategorySlug(current.name) : `catalog-${toCategorySlug(current.name)}` }
        : {}),
    }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/categories", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          name: form.name,
          slug: form.slug,
          parentId: form.parentId || null,
          sortOrder: Number(form.sortOrder),
          isActive: form.isActive,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Kategori gagal disimpan.");
      setEditing(false);
      setForm(emptyForm);
      setSlugEdited(false);
      setMessage("Kategori berhasil disimpan. Referensi produk dan riwayat transaksi tetap memakai ID yang sama.");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kategori gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  function renderCategory(category: AdminCategory, root = false) {
    const children = categories
      .filter((item) => item.parent_id === category.id)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    const editable = managedIds.has(category.id);
    return (
      <div key={category.id} className={root ? "rounded-2xl border border-gray-200 p-4 sm:p-5" : "rounded-xl bg-gray-50 p-3"}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-950">{category.name}<span className="ml-2 text-xs font-normal text-gray-400">/{category.slug}</span></p>
            <p className="mt-1 text-xs text-gray-500">{category.product_count} produk · Urutan {category.sort_order} · {category.is_active ? "Aktif" : "Nonaktif"}</p>
          </div>
          {canWrite && editable
            ? <button type="button" onClick={() => startEdit(category)} className="shrink-0 rounded-full border border-[#001424] bg-[#001424] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Edit</button>
            : <span className="shrink-0 rounded-full bg-gray-100 px-3 py-1.5 text-[11px] font-medium text-gray-500">{editable ? "Baca saja" : "Legacy · baca saja"}</span>}
        </div>
        {root ? <div className="mt-4 space-y-2 border-l-2 border-gray-100 pl-3 sm:pl-4">
          {children.map((child) => renderCategory(child))}
          {!children.length ? <p className="py-2 text-xs text-gray-500">Belum ada subkategori.</p> : null}
        </div> : null}
      </div>
    );
  }

  const editingCategory = categories.find((item) => item.id === form.id);
  const editingRoot = editingCategory ? isCatalogRoot(editingCategory) : false;
  const availableParents = roots.filter((item) => (item.is_active || item.id === form.parentId) && item.id !== form.id);
  const legacyRootIds = new Set(legacy.filter((item) => item.parent_id === null).map((item) => item.id));

  return (
    <div className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">Kategori dinonaktifkan secara non-destruktif. ID kategori lama tetap dipakai produk; SKU dan transaksi tidak diubah.</p>
        {canWrite ? <button type="button" onClick={startCreate} className="rounded-full bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Tambah kategori</button> : null}
      </div>

      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {message ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p> : null}

      {editing && canWrite ? <form onSubmit={save} className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold">{form.id ? "Edit kategori" : "Kategori baru"}</h2>
          {form.id ? <span className="text-xs text-gray-500">ID dipertahankan</span> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-700">Nama kategori
            <input required minLength={2} maxLength={80} value={form.name} onChange={(event) => updateName(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold text-gray-700">Slug {form.id ? "(tidak dapat diubah)" : ""}
            <input required maxLength={100} value={form.slug} disabled={Boolean(form.id)} onChange={(event) => { setSlugEdited(true); setForm((current) => ({ ...current, slug: event.target.value })); }} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm disabled:bg-gray-100 disabled:text-gray-500" />
            {!form.id ? <span className="mt-1 block font-normal text-gray-500">Kategori utama memakai awalan catalog-. Slug menjadi alamat katalog.</span> : null}
          </label>
          <label className="text-xs font-semibold text-gray-700">Kategori induk
            <select value={form.parentId} disabled={editingRoot} onChange={(event) => updateParent(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm disabled:bg-gray-100">
              <option value="">Kategori utama</option>
              {availableParents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {editingRoot ? <span className="mt-1 block font-normal text-gray-500">Kategori utama tidak dapat dipindah menjadi subkategori.</span> : null}
          </label>
          <label className="text-xs font-semibold text-gray-700">Urutan
            <input type="number" min={0} max={10000} step={1} required value={form.sortOrder} onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm" />
          </label>
          {form.id ? <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 sm:col-span-2">
            <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} />Aktif
          </label> : null}
        </div>
        {form.parentId && !availableParents.length ? <p className="mt-3 text-xs text-amber-700">Aktifkan kategori utama sebelum menambah atau memindahkan subkategori.</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="rounded-full bg-[#001424] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Menyimpan..." : form.id ? "Simpan perubahan" : "Tambah kategori"}</button>
          <button type="button" disabled={saving} onClick={cancelEdit} className="rounded-full border border-[#001424] bg-[#001424] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Batal</button>
        </div>
      </form> : null}

      <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-bold">Kategori katalog</h2><span className="text-xs text-gray-500">{roots.length} kategori utama</span></div>
        {loading ? <p role="status" className="py-6 text-center text-sm text-gray-500">Memuat kategori...</p>
          : roots.length ? <div className="space-y-3">{roots.map((category) => renderCategory(category, true))}</div>
            : <p className="py-8 text-center text-sm text-gray-500">Belum ada kategori katalog. Tambahkan kategori utama untuk memulai.</p>}
      </div>

      {legacy.length ? <details className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-bold">Kategori legacy (baca saja) · {legacy.length}</summary>
        <p className="my-3 text-xs text-gray-500">Kategori legacy tetap tersedia untuk referensi produk lama. Kelola hanya kategori katalog agar hubungan produk yang ada tetap aman.</p>
        <div className="space-y-2">{legacy.filter((item) => item.parent_id === null).map((category) => renderCategory(category, true))}
          {legacy.filter((item) => item.parent_id !== null && !legacyRootIds.has(item.parent_id)).map((category) => renderCategory(category))}</div>
      </details> : null}
    </div>
  );
}
