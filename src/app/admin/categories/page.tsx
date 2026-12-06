import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { AdminCategoryManagement } from "./category-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/");
  const categories = await withAuthenticatedDb((tx) => tx`
    select c.id,c.parent_id,c.name,c.slug,c.sort_order,c.is_active,c.vertical,
      (select count(*)::int from public.products p where p.category_id=c.id) as product_count
    from public.categories c order by c.parent_id nulls first,c.sort_order,c.name
  `);
  const canWrite = access.roles.some((role) => role === "admin" || role === "super_admin");
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">CATALOG / TAXONOMY</p><h1 className="mt-2 text-3xl font-black">Kategori</h1><p className="mt-2 text-sm text-gray-600">Kelola kategori katalog dan subkategori marketplace.</p><AdminCategoryManagement initialCategories={categories.map((category) => ({id:String(category.id),parent_id:category.parent_id ? String(category.parent_id) : null,name:String(category.name),slug:String(category.slug),vertical:String(category.vertical),sort_order:Number(category.sort_order),is_active:Boolean(category.is_active),product_count:Number(category.product_count)}))} canWrite={canWrite}/></section></main>;
}
