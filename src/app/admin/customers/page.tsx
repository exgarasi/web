import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { parseAdminCustomerFilters } from "@/lib/admin-dashboard";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { CustomerStatus } from "./customer-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = { q?: string | string[]; status?: string | string[] };

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await getAdminAccess("users.manage");
  if (!access) redirect("/");
  const filters = parseAdminCustomerFilters(await searchParams);
  const searchPattern = filters.search ? `%${filters.search}%` : null;
  const customers = await withAuthenticatedDb((tx) => tx`
    select u.id,u.full_name,u.email,u.status::text as status,u.created_at,
      coalesce(array_agg(distinct ur.role) filter(where ur.role is not null),array[]::text[]) as roles,
      count(distinct o.id)::int as order_count
    from public.users u left join public.user_roles ur on ur.user_id=u.id
    left join public.orders o on o.buyer_user_id=u.id
    where (${filters.status || null}::text is null or u.status::text=${filters.status || null}::text)
      and (${searchPattern}::text is null or u.full_name ilike ${searchPattern}::text or u.email ilike ${searchPattern}::text)
    group by u.id order by u.created_at desc limit 200
  `);
  const superAdmin = access.roles.includes("super_admin");
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">PEOPLE / CUSTOMERS</p><h1 className="mt-2 text-3xl font-black">Pelanggan</h1><p className="mt-2 text-sm text-gray-600">Status akun dan ringkasan aktivitas. Perubahan status dicatat di audit history; perubahan role tidak dilakukan dari halaman ini.</p>
    <form method="get" className="mt-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto_auto] sm:items-end">
      <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="customer-search">Cari nama atau email<input id="customer-search" name="q" type="search" maxLength={80} defaultValue={filters.search} placeholder="Nama atau email" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" /></label>
      <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="customer-status">Status akun<select id="customer-status" name="status" defaultValue={filters.status} className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><option value="">Semua status</option><option value="active">Aktif</option><option value="suspended">Ditangguhkan</option><option value="pending">Menunggu verifikasi</option></select></label>
      <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Terapkan filter</button><Link href="/admin/customers" className="rounded-lg border border-[#001424] bg-[#001424] px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Reset</Link>
    </form>
    <p className="mt-3 text-xs text-gray-500">{filters.search || filters.status ? `Hasil: ${customers.length} · ` : ""}Menampilkan maksimal 200 akun terbaru yang cocok.</p>
    <div className="mt-6 overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Nama / email</th><th className="p-4">Role</th><th className="p-4">Pesanan</th><th className="p-4">Bergabung</th><th className="p-4">Status</th><th className="p-4 text-right">Aksi</th></tr></thead><tbody>{customers.map((customer) => { const roles = Array.isArray(customer.roles) ? customer.roles as string[] : []; const privileged = roles.some((role) => role === "admin" || role === "super_admin"); const status = String(customer.status); return <tr key={String(customer.id)} className="border-t"><td className="p-4"><strong>{String(customer.full_name)}</strong><p className="text-xs text-gray-500">{String(customer.email)}</p></td><td className="p-4">{roles.join(", ") || "—"}</td><td className="p-4">{Number(customer.order_count)}</td><td className="p-4">{new Date(String(customer.created_at)).toLocaleDateString("id-ID")}</td><td className="p-4">{status}</td><td className="p-4 text-right"><CustomerStatus id={String(customer.id)} status={status} disabled={(privileged && !superAdmin) || String(customer.id) === access.user.id}/></td></tr>; })}{!customers.length && <tr><td colSpan={6} className="p-10 text-center text-gray-500">{filters.search || filters.status ? "Tidak ada akun yang cocok dengan filter ini." : "Belum ada akun."}</td></tr>}</tbody></table></div></section></main>;
}

