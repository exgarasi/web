import { LocaleText } from "@/components/locale-text";

export function WorkspaceFooter({ workspace }: { workspace: "Admin" | "Seller" | "Akun" }) {
  const workspaceEn = workspace === "Akun" ? "Account" : workspace;
  return (
    <footer className="mt-auto border-t border-gray-200 bg-white px-5 py-5 text-xs text-gray-500 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <span>EXGARASI · <LocaleText id={workspace} en={workspaceEn} /></span>
        <span><LocaleText id="Marketplace otomotif untuk enthusiast." en="Automotive marketplace for enthusiasts." /></span>
      </div>
    </footer>
  );
}
