import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { LocaleText } from "@/components/locale-text";
import { roleHasPermission } from "@/lib/admin-role-permissions";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { AdminListingModeration } from "./listing-moderation";
import { AdminProductForm } from "./admin-product-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminModerationQueueRow = {
  listing_id: string;
  seller_sku: string;
  title: string;
  price_amount: string;
  currency: string;
  condition: string;
  listing_status: string;
  moderation_status: string;
  store_name: string;
  stock: number | null;
  image_key: string | null;
};

export default async function AdminCatalogPage() {
  const access = await getAdminAccess("catalog.read");
  if (!access) redirect("/");
  const { user, roles } = access;

  const categories = await withAuthenticatedDb(async (tx) => tx`
    select id, name from public.categories
    where is_active = true and vertical = 'automotive'
    order by sort_order, name
  `);

  const products = await withAuthenticatedDb(async (tx) => {
    const queue = await tx`select * from public.app_admin_catalog_queue()` as AdminModerationQueueRow[];
    const canReadCategoryStatus = roles.some((role) => role === "admin" || role === "super_admin");
    const categoryStatusRows = canReadCategoryStatus && queue.length
      ? await tx`
          select l.id as listing_id, p.category_id::text as category_id,
            c.is_active as category_is_active, c.vertical as category_vertical, c.slug as category_slug,
            c.parent_id::text as category_parent_id,
            root.is_active as root_is_active, root.vertical as root_vertical, root.slug as root_slug,
            root.parent_id::text as root_parent_id, s.status::text as store_status
          from public.listings l
          join public.products p on p.id = l.product_id
          join public.stores s on s.id = l.store_id
          left join public.categories c on c.id = p.category_id
          left join public.categories root on root.id = c.parent_id
          where l.id = any(${queue.map((item) => String(item.listing_id))}::uuid[])
        `
      : [];
    const categoryByListing = new Map(categoryStatusRows.map((row) => {
      const id = row.category_id ? String(row.category_id) : null;
      const isVisibleInBuyerNavigation = row.category_vertical === "automotive"
        && Boolean(row.category_is_active)
        && (row.category_parent_id == null
          ? String(row.category_slug ?? "").startsWith("catalog-")
          : Boolean(row.root_is_active) && row.root_vertical === "automotive"
            && row.root_parent_id == null && String(row.root_slug ?? "").startsWith("catalog-"));
      const status = !id ? "unknown" as const
        : !row.category_is_active ? "inactive" as const
        : isVisibleInBuyerNavigation ? "active" as const : "non_buyer" as const;
      return [String(row.listing_id), { id, status, storeStatus: String(row.store_status ?? "unknown") }] as const;
    }));
    return queue.map((item) => ({ ...item, categoryCheck: categoryByListing.get(String(item.listing_id)) ?? { id: null, status: "unknown" as const, storeStatus: "unknown" } }));
  });

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
      <AccountHeader name={user.full_name || "Administrator"} email={user.email} roles={roles} active="admin" />
      <AdminWorkspaceNav roles={access.roles} />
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
        {access.activeRole === "admin" || access.activeRole === "super_admin" ? <AdminProductForm categories={categories.map((item) => ({ id: String(item.id), name: String(item.name) }))} /> : null}
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          Queue ini hanya menampilkan 100 listing terbaru untuk ditinjau. Listing yang sudah disetujui belum bisa ditangguhkan dari panel ini, dan laporan pengguna belum memiliki inbox terhubung.
        </div>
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
              condition: String(item.condition),
              categoryId: item.categoryCheck.id,
              categoryStatus: item.categoryCheck.status,
              storeStatus: item.categoryCheck.storeStatus,
              hasPhoto: Boolean(item.image_key),
              imageUrl: resolvePublicImageUrl(item.image_key ? String(item.image_key) : null),
            }))} canReadAudit={roles.some((role) => roleHasPermission(role, "audit.read"))}
              canReadFullDetails={roles.some((role) => role === "admin" || role === "super_admin")}
              canApproveListing={roles.some((role) => roleHasPermission(role, "catalog.moderate"))}
              canBulkApprove={roles.some((role) => role === "admin" || role === "super_admin")} />
          )}
        </div>
      </section>
      <WorkspaceFooter workspace="Admin" />
    </main>
  );
}
