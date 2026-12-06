import Link from "next/link";
import { LocaleText } from "@/components/locale-text";
import { BrandLogo } from "@/components/brand-logo";

export function WorkspaceFooter({ workspace }: { workspace: "Admin" | "Seller" | "Akun" }) {
  const workspaceEn = workspace === "Akun" ? "Account" : workspace;
  const homeHref = workspace === "Seller"
    ? "/seller/dashboard"
    : workspace === "Admin"
      ? "/admin/dashboard"
      : "https://exgarasi.id";

  return (
    <footer className="mt-auto border-t border-[#e5eaf0] bg-white px-5 py-6 text-xs text-[#596273] sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Link href={homeHref} className="inline-flex items-center gap-2.5 text-[#001424]">
          <BrandLogo className="w-[132px]" />
          <span className="font-semibold text-[#596273]">· <LocaleText id={workspace} en={workspaceEn} /></span>
        </Link>
        <span>© {new Date().getFullYear()} EXGARASI · <LocaleText id="Marketplace otomotif untuk enthusiast." en="Automotive marketplace for enthusiasts." /></span>
      </div>
    </footer>
  );
}
