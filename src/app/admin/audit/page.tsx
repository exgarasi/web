import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(safeMetadata);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !/email|phone|token|password|secret|document|review_note|payload/i.test(key)).map(([key, item]) => [key, safeMetadata(item)]));
}

export default async function AdminAuditPage() {
  const access = await getAdminAccess("audit.read");
  if (!access) redirect("/");
  const rows = await withAuthenticatedDb((tx) => tx`
    select a.id,a.action,a.resource_type,a.resource_id,a.metadata,a.created_at,u.full_name as actor_name
    from public.audit_logs a left join public.users u on u.id=a.actor_user_id
    order by a.created_at desc limit 300
  `);
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-7xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">SECURITY / AUDIT</p><h1 className="mt-2 text-3xl font-black">Audit history</h1><p className="mt-2 text-sm text-gray-600">Riwayat tindakan admin yang tersedia. Metadata sensitif disaring dari tampilan.</p><div className="mt-6 space-y-3">{rows.map((row) => <article key={String(row.id)} className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{String(row.action)}</strong><time className="text-xs text-gray-500">{new Date(String(row.created_at)).toLocaleString("id-ID")}</time></div><p className="mt-2 text-xs text-gray-600">{String(row.actor_name ?? "System")} · {String(row.resource_type)} · {String(row.resource_id ?? "—")}</p><pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-700">{JSON.stringify(safeMetadata(row.metadata), null, 2)}</pre></article>)}{!rows.length && <p className="rounded-xl border bg-white p-8 text-center text-sm text-gray-500">Belum ada audit entry.</p>}</div></section></main>;
}
