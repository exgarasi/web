import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { CustomerStatus } from "./customer-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const access = await getAdminAccess("users.manage");
  if (!access) redirect("/");
  const customers = await withAuthenticatedDb((tx) => tx`
    select u.id,u.full_name,u.email,u.status::text as status,u.created_at,
      coalesce(array_agg(distinct ur.role) filter(where ur.role is not null),array[]::text[]) as roles,
      count(distinct o.id)::int as order_count
    from public.users u left join public.user_roles ur on ur.user_id=u.id
    left join public.orders o on o.buyer_user_id=u.id
    group by u.id order by u.created_at desc limit 200
  `);
  const superAdmin = access.roles.includes("super_admin");
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">PEOPLE / CUSTOMERS</p><h1 className="mt-2 text-3xl font-black">Pelanggan</h1><p className="mt-2 text-sm text-gray-600">Status akun dan ringkasan aktivitas. Perubahan status dicatat di audit history; perubahan role tidak dilakukan dari halaman ini.</p><div className="mt-6 overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Nama / email</th><th className="p-4">Role</th><th className="p-4">Pesanan</th><th className="p-4">Bergabung</th><th className="p-4">Status</th><th className="p-4 text-right">Aksi</th></tr></thead><tbody>{customers.map((customer) => { const roles = Array.isArray(customer.roles) ? customer.roles as string[] : []; const privileged = roles.some((role) => role === "admin" || role === "super_admin"); const status = String(customer.status); return <tr key={String(customer.id)} className="border-t"><td className="p-4"><strong>{String(customer.full_name)}</strong><p className="text-xs text-gray-500">{String(customer.email)}</p></td><td className="p-4">{roles.join(", ") || "—"}</td><td className="p-4">{Number(customer.order_count)}</td><td className="p-4">{new Date(String(customer.created_at)).toLocaleDateString("id-ID")}</td><td className="p-4">{status}</td><td className="p-4 text-right"><CustomerStatus id={String(customer.id)} status={status} disabled={(privileged && !superAdmin) || String(customer.id) === access.user.id}/></td></tr>; })}{!customers.length && <tr><td colSpan={6} className="p-10 text-center text-gray-500">Belum ada akun.</td></tr>}</tbody></table></div></section></main>;
}
