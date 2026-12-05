export function SellerStatus({ status }: { status: string }) {
  return <span className="rounded-full bg-gray-100 px-3 py-2 text-xs font-semibold">{status}</span>;
}
