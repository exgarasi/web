import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { sanitizeAuditMetadata } from "@/lib/admin-audit-sanitizer";
import { parseAdminAuditFilters, type AdminAuditSearchParams } from "@/lib/admin-audit-filter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<AdminAuditSearchParams> }) {
  const access = await getAdminAccess("audit.read");
  if (!access) redirect("/");
  const params = await searchParams;
  const { requestedResourceId, resourceId, domain, invalidResourceId } = parseAdminAuditFilters(params);
  const rows = await withAuthenticatedDb((tx) => tx`
    select a.id,a.action,a.resource_type,a.resource_id,a.metadata,a.created_at,u.full_name as actor_name
    from public.audit_logs a left join public.users u on u.id=a.actor_user_id
    where (${resourceId}::uuid is null or a.resource_id=${resourceId}::uuid)
      and (${domain}='all' or a.action like 'catalog.%')
    order by a.created_at desc limit 300
  `);
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">SECURITY / AUDIT</p><h1 className="mt-2 text-3xl font-black">Audit history</h1><p className="mt-2 text-sm text-gray-600">Riwayat tindakan admin yang tersedia. Metadata sensitif disaring dari tampilan.</p>
    <form method="get" className="mt-5 flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row sm:flex-wrap sm:items-end sm:p-4"><label className="grid w-full gap-1 text-xs font-semibold text-gray-600 sm:w-auto">Jenis tindakan<select name="domain" defaultValue={domain} className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm sm:w-auto"><option value="all">Semua</option><option value="catalog">Katalog dan moderasi</option></select></label><label className="grid w-full min-w-0 flex-1 gap-1 text-xs font-semibold text-gray-600 sm:min-w-64">ID resource<input name="resourceId" maxLength={36} defaultValue={resourceId ?? requestedResourceId ?? ""} className="h-10 w-full min-w-0 rounded-lg border border-gray-300 px-3 font-mono text-xs" placeholder="UUID listing/kategori" /></label><button className="h-10 w-full rounded-lg bg-[#001424] px-4 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] sm:w-auto">Filter</button></form>
    {rows.length === 300 ? <p role="status" className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Menampilkan maksimum 300 entri terbaru. Gunakan filter untuk mempersempit hasil saat mencari riwayat lebih lama.</p> : null}
    {invalidResourceId ? <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">ID resource harus berupa UUID. Filter ID diabaikan.</p> : null}
    {resourceId ? <p className="mt-3 text-xs text-gray-500">Menampilkan audit untuk resource {resourceId}.</p> : null}
    <div className="mt-6 space-y-3">{rows.map((row) => <article key={String(row.id)} className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{String(row.action)}</strong><time dateTime={String(row.created_at)} className="text-xs text-gray-500">{new Date(String(row.created_at)).toLocaleString("id-ID")}</time></div><p className="mt-2 text-xs text-gray-600">{String(row.actor_name ?? "System")} · {String(row.resource_type)} · {String(row.resource_id ?? "—")}</p><pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-700">{JSON.stringify(sanitizeAuditMetadata(row.metadata), null, 2)}</pre></article>)}{!rows.length && <p className="rounded-xl border bg-white p-8 text-center text-sm text-gray-500">Tidak ada audit entry yang cocok dengan filter.</p>}</div></section></main>;
}
