import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { LocaleText } from "@/components/locale-text";
import { AdminListingModeration } from "./listing-moderation";
import { AdminProductForm } from "./admin-product-form";
import { AdminCategoryManagement } from "./category-management";
import { AdminVehicleBrandManagement } from "./vehicle-brand-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/");
  const { user, roles } = access;

  const categories = await withAuthenticatedDb(async (tx) => tx`
    select c.id, c.name from public.categories c
    where c.is_active = true
      and (
        c.slug = any(array[
          'catalog-diecast','catalog-spare-parts','catalog-aksesori-otomotif',
          'catalog-rc-hobby','catalog-apparel-lifestyle','catalog-lainnya'
        ]::text[])
        or c.parent_id in (
          select id from public.categories
          where parent_id is null and is_active = true
            and slug = any(array[
              'catalog-diecast','catalog-spare-parts','catalog-aksesori-otomotif',
              'catalog-rc-hobby','catalog-apparel-lifestyle','catalog-lainnya'
            ]::text[])
        )
      )
    order by c.sort_order, c.name
  `);

  const products = await withAuthenticatedDb(async (tx) => tx`
    select * from public.app_admin_catalog_queue()
  `);

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
      <AccountHeader name={user.full_name || "Administrator"} email={user.email} roles={roles} active="admin" />
      <AdminWorkspaceNav />
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/admin/dashboard" className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-sky-600"><ArrowLeft size={16}/> <LocaleText id="Dashboard" en="Dashboard" /></Link>
          <span className="text-sm font-black tracking-widest">EXGARASI <span className="text-sky-500">ADMIN</span></span>
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-5 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#0099ff]"><LocaleText id="Product management" en="Product management" /></p><h1 className="mt-2 text-3xl font-semibold tracking-tight"><LocaleText id="Katalog produk" en="Product catalog" /></h1><p className="mt-2 text-sm text-gray-500"><LocaleText id="Kelola listing produk EXGARASI dan partner seller." en="Manage EXGARASI and partner seller listings." /></p></div>
        </div>
        {access.activeRole === "admin" || access.activeRole === "super_admin" ? <AdminCategoryManagement /> : null}
        {access.activeRole === "admin" || access.activeRole === "super_admin" ? <AdminVehicleBrandManagement /> : null}
        {access.activeRole === "admin" || access.activeRole === "super_admin" ? <AdminProductForm categories={categories.map((item) => ({ id: String(item.id), name: String(item.name) }))} /> : null}
        <div className="mt-7 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4"><p className="text-sm font-semibold"><LocaleText id="Daftar listing" en="Listing list" /></p><span className="text-xs text-gray-400">{products.length} <LocaleText id="listing terbaru · maks. 100" en="latest listings · max 100" /></span></div>
          {products.length === 0 ? <div className="px-6 py-16 text-center text-sm text-gray-500"><LocaleText id="Belum ada listing produk." en="No product listings yet." /></div> : (
            <AdminListingModeration listings={products.map((item) => ({
              id: String(item.listing_id),
              title: String(item.title),
              sku: String(item.seller_sku),
              storeName: String(item.store_name),
              status: String(item.listing_status),
              moderationStatus: String(item.moderation_status),
              stock: Number(item.stock ?? 0),
              price: String(item.price_amount),
              currency: String(item.currency),
            }))} />
          )}
        </div>
      </section>
      <WorkspaceFooter workspace="Admin" />
    </main>
  );
}
