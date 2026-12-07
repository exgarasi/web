import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerCatalogProductForm, type CatalogOption, type StoreOption } from "./product-form";
import { SellerWorkspaceNav } from "../../seller-workspace-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function NewSellerCatalogProductPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") redirect("/sign-in");
  if (!Array.isArray(user.roles) || !user.roles.includes("seller")) redirect("/account/dashboard");

  const data = await withAuthenticatedDb(async (tx) => {
    const stores = await tx`
      select s.id, s.name from public.stores s
      where s.status = 'active'
        and (s.owner_user_id = ${user.id}::uuid or exists (
          select 1 from public.store_members sm where sm.store_id=s.id
            and sm.user_id=${user.id}::uuid and sm.member_role in ('owner','manager','catalog')
        )) order by s.name
    `;
    const categories = await tx`
      select c.id, c.name, (
        select count(*)::int from public.categories match
        left join public.categories match_root on match_root.id=match.parent_id
        where match.is_active and lower(match.name)=lower(c.name) and (
          (match.parent_id is null and match.slug like 'catalog-%')
          or (match.parent_id is not null and match_root.parent_id is null and match_root.is_active and match_root.slug like 'catalog-%')
        )
      ) as name_count
      from public.categories c
      left join public.categories root on root.id=c.parent_id
      where c.is_active and c.vertical = 'automotive' and (
        (c.parent_id is null and c.slug like 'catalog-%')
        or (c.parent_id is not null and root.parent_id is null and root.is_active and root.vertical = 'automotive' and root.slug like 'catalog-%')
      ) order by c.sort_order, c.name
    `;
    const brands = await tx`select name from public.brands order by name limit 500`;
    return { stores, categories, brands };
  });

  const stores: StoreOption[] = data.stores.map((row) => ({ id: String(row.id), name: String(row.name) }));
  const categories: CatalogOption[] = data.categories
    .filter((row) => Number(row.name_count) === 1)
    .map((row) => ({ value: String(row.id), label: String(row.name) }));
  const brands = data.brands.map((row) => String(row.name));

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="seller" />
    <SellerWorkspaceNav active="products" />
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 lg:py-12">
      <Link href="/seller/listings" className="text-xs font-semibold text-[#667085] hover:text-sky-600">← Kembali ke produk & stok</Link>
      <div className="mt-5"><p className="text-[10px] font-bold tracking-[.2em] text-sky-600">EXGARASI / SELLER CENTER</p><h1 className="mt-2 text-3xl font-black tracking-tight">Tambah produk katalog</h1><p className="mt-2 text-sm text-gray-500">Produk disimpan sebagai draft dan menunggu moderasi Admin sebelum ditampilkan.</p></div>
      {!stores.length ? <section className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-7"><h2 className="font-bold">Toko aktif belum tersedia</h2><p className="mt-2 text-sm text-gray-600">Produk katalog dapat ditambahkan setelah toko aktif dan Anda mendapat akses katalog.</p></section>
        : !categories.length ? <section className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-7"><h2 className="font-bold">Belum ada kategori katalog aktif</h2><p className="mt-2 text-sm text-gray-600">Admin perlu mengaktifkan kategori di <Link href="https://admin.exgarasi.id/admin/categories" className="font-semibold text-sky-700 underline">Admin Center → Kategori</Link>. Setelah kategori aktif, formulir produk akan muncul di sini. Data produk tidak akan disimpan ke kategori nonaktif.</p></section>
        : <SellerCatalogProductForm stores={stores} categories={categories} brands={brands} />}
    </div>
    <WorkspaceFooter workspace="Seller" />
  </main>;
}
