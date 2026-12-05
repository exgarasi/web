import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { CommissionForm } from "./commission-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCommissionsPage() {
  const access = await getAdminAccess("finance.read");
  if (!access) redirect("/");
  const canRead = access.roles.some((role) => role === "admin" || role === "super_admin");
  const data = canRead ? await withAuthenticatedDb(async (tx) => {
    const [rules, sellers, categories] = await Promise.all([
      tx`select cr.id, cr.category_id, c.name as category_name, cr.rate_bps, cr.fixed_fee_amount, cr.effective_from, cr.effective_until, cr.is_active
         from public.commission_rules cr left join public.categories c on c.id=cr.category_id
         where cr.store_type='partner' order by cr.effective_from desc limit 300`,
      tx`select id, name, commission_rate_bps from public.stores where store_type='partner' order by name limit 500`,
      tx`select id, name from public.categories where vertical='automotive' order by sort_order, name limit 300`,
    ]);
    return { rules: rules.map((row) => ({ ...row, id: String(row.id), rate_bps: Number(row.rate_bps), fixed_fee_amount: Number(row.fixed_fee_amount), effective_from: String(row.effective_from), effective_until: row.effective_until ? String(row.effective_until) : null, is_active: Boolean(row.is_active), category_name: row.category_name ? String(row.category_name) : null })), sellers: sellers.map((row) => ({ id: String(row.id), name: String(row.name), commission_rate_bps: row.commission_rate_bps == null ? null : Number(row.commission_rate_bps) })), categories: categories.map((row) => ({ id: String(row.id), name: String(row.name) })) };
  }) : { rules: [], sellers: [], categories: [] };
  const canEdit = access.roles.some((role) => role === "admin" || role === "super_admin");

  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">FINANCE / COMMISSION</p><h1 className="mt-2 text-3xl font-black">Manajemen komisi</h1><p className="mt-2 max-w-3xl text-sm text-gray-600">Urutan yang dipakai checkout: seller → kategori → global. Tarif global hanya untuk partner. Tidak ada tarif bawaan; atur nilai yang sudah disepakati sebelum checkout partner diaktifkan.</p><CommissionForm sellers={data.sellers} categories={data.categories} rules={data.rules} canEdit={canEdit}/></section></main>;
}
