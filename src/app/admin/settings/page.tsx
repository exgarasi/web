import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { AccountHeader } from "@/components/account-header";
import { OfficialContactForm } from "./official-contact-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const access = await getAdminAccess("finance.read");
  if (!access) redirect("/");
  const canEdit = access.roles.some((role) => role === "admin" || role === "super_admin");
  const official = canEdit ? await withAuthenticatedDb((tx) => tx`select name,support_phone,support_email from public.stores where store_type='official' order by created_at asc limit 1`) : [];
  const store = official[0];
  return <main className="min-h-screen bg-[#f7f9fc]"><AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin"/><AdminWorkspaceNav roles={access.roles}/><section className="mx-auto max-w-5xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-sky-600">PLATFORM / SETTINGS</p><h1 className="mt-2 text-3xl font-black">Pengaturan operasional</h1><h2 className="mt-7 text-xl font-bold">Toko resmi & WhatsApp Official</h2>{store ? <OfficialContactForm phone={String(store.support_phone ?? "")} email={String(store.support_email ?? "")} canEdit={canEdit}/> : <p className="mt-4 rounded-xl border bg-white p-5 text-sm text-gray-600">Toko resmi atau akses database belum tersedia.</p>}<div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"><strong>Konfigurasi marketplace umum belum terhubung.</strong><p className="mt-1">Backend saat ini tidak menyediakan tabel/API untuk kebijakan marketplace, kanal DOKU, atau operational flags. Jangan simpan konfigurasi tersebut di variabel lokal atau ubah deployment bersama tanpa persetujuan integrasi.</p></div></section></main>;
}
