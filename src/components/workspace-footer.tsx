export function WorkspaceFooter({ workspace }: { workspace: "Admin" | "Seller" | "Akun" }) {
  return (
    <footer className="mt-auto border-t border-gray-200 bg-white px-5 py-5 text-xs text-gray-500 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <span>EXGARASI · {workspace}</span>
        <span>Marketplace otomotif untuk enthusiast.</span>
      </div>
    </footer>
  );
}
