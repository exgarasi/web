import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const access = await getAdminAccess("customers.read");
  if (!access) redirect("/admin/dashboard");
  const rows = await withAuthenticatedDb(tx => tx`
    select u.id, u.full_name, u.email, u.phone, u.status::text as status, u.created_at,
      count(o.id)::int as order_count,
      coalesce(sum(o.total_amount) filter (where o.status in ('paid','processing','partially_shipped','shipped','completed')),0)::bigint as paid_total
    from public.users u
    left join public.user_roles ur on ur.user_id=u.id and ur.role='buyer'
    left join public.orders o on o.buyer_user_id=u.id
    where ur.user_id is not null
    group by u.id
    order by u.created_at desc
    limit 500
  `);
  return <main className="min-h-screen bg-[#f7f9fc] text-gray-950">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/admin/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Dashboard Admin</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">PEOPLE / CUSTOMERS</p>
      <h1 className="mt-2 text-3xl font-black">Pelanggan</h1>
      <p className="mt-2 text-sm text-gray-500">Direktori akun pembeli dan ringkasan aktivitas pesanan. Data kontak hanya untuk admin berizin.</p>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-white">
        <table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Nama / Email</th><th className="p-4">Telepon</th><th className="p-4">Status</th><th className="p-4 text-right">Pesanan</th><th className="p-4 text-right">Nilai terbayar</th><th className="p-4">Terdaftar</th></tr></thead>
          <tbody>{rows.map(r=><tr key={String(r.id)} className="border-t"><td className="p-4"><p className="font-semibold">{String(r.full_name)}</p><p className="text-xs text-gray-500">{String(r.email)}</p></td><td className="p-4">{r.phone?String(r.phone):"—"}</td><td className="p-4">{String(r.status)}</td><td className="p-4 text-right">{Number(r.order_count)}</td><td className="p-4 text-right">{Number(r.paid_total).toLocaleString("id-ID")}</td><td className="p-4 text-xs text-gray-500">{new Date(String(r.created_at)).toLocaleDateString("id-ID")}</td></tr>)}</tbody>
        </table>
        {rows.length===0 && <p className="p-10 text-center text-sm text-gray-500">Belum ada akun pembeli.</p>}
      </div>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
