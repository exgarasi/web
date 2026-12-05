import { PaymentsReviewView } from "./payments-review-view";
import { getAdminAccess } from "@/lib/admin-permissions";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata = { title: "Verifikasi Pembayaran | EXGARASI" };

export default async function AdminPaymentsPage() {
  const access = await getAdminAccess("payments.verify");
  if (!access) redirect("/admin/dashboard");
  return <div className="min-h-screen bg-[#f7f9fc] text-gray-950">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <div className="mx-auto max-w-7xl px-5 py-8"><PaymentsReviewView /></div>
    <WorkspaceFooter workspace="Admin" />
  </div>;
}
