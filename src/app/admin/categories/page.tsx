import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/");
  const categories = await withAuthenticatedDb((tx) => tx`
    select c.id,c.parent_id,c.name,c.slug,c.sort_order,c.is_active,c.vertical,
      (select count(*)::int from public.products p where p.category_id=c.id) as product_count
    from public.categories c where c.vertical='automotive' order by c.sort_order,c.name
  `);
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">CATALOG / TAXONOMY</p><h1 className="mt-2 text-3xl font-black">Kategori</h1><p className="mt-2 text-sm text-gray-600">Hierarki kategori dan jumlah produk yang merujuk padanya.</p><div role="status" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"><strong>Integrasi diperlukan untuk perubahan.</strong><p className="mt-1">Skema ini tidak menyediakan kebijakan tulis kategori atau fungsi audit yang dapat dipanggil role Admin. Karena itu tambah, edit, urut, aktif/nonaktif, dan subkategori belum dapat disimpan aman tanpa koordinasi database/RLS.</p><p className="mt-2">Saat disiapkan, perubahan kategori harus memperbarui referensi produk tanpa menghapus produk, SKU, atau transaksi lama.</p></div><div className="mt-6 overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Nama</th><th className="p-4">Slug</th><th className="p-4">Induk</th><th className="p-4">Urutan</th><th className="p-4">Produk</th><th className="p-4">Status</th></tr></thead><tbody>{categories.map((category) => <tr key={String(category.id)} className="border-t"><td className="p-4 font-semibold">{String(category.name)}</td><td className="p-4">{String(category.slug)}</td><td className="p-4">{category.parent_id ? String(category.parent_id) : "—"}</td><td className="p-4">{Number(category.sort_order)}</td><td className="p-4">{Number(category.product_count)}</td><td className="p-4">{category.is_active ? "Aktif" : "Nonaktif"}</td></tr>)}{!categories.length && <tr><td className="p-8 text-center text-gray-500" colSpan={6}>Kategori belum tersedia.</td></tr>}</tbody></table></div></section></main>;
}
