import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminAccess } from "@/lib/admin-permissions";
import { SellerVerificationQueue } from "./review-queue";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { LocaleText } from "@/components/locale-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SellerVerificationsPage() {
  const access = await getAdminAccess("sellers.admin");
  if (!access) redirect("/");
  const { user, roles } = access;
  return <main className="min-h-screen bg-[#f7f9fc] text-gray-950">\n    <AccountHeader name={user.full_name || "Administrator"} email={user.email} roles={roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <header className="border-b border-gray-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link href="/admin/dashboard" className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-sky-600"><ArrowLeft size={16}/> <LocaleText id="Dashboard" en="Dashboard" /></Link><span className="text-sm font-black tracking-widest">EXGARASI <span className="text-sky-500">ADMIN</span></span></div></header>
    <section className="mx-auto max-w-5xl px-5 py-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-[#0099ff]"><LocaleText id="Seller management" en="Seller management" /></p><h1 className="mt-2 text-3xl font-semibold tracking-tight"><LocaleText id="Verifikasi seller" en="Seller verification" /></h1><p className="mt-2 text-sm text-gray-500"><LocaleText id="Tinjau pengajuan partner dan aktifkan toko setelah disetujui." en="Review partner applications and activate stores after approval." /></p><SellerVerificationQueue/></section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}
