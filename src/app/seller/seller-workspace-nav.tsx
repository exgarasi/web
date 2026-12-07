import Link from "next/link";
import { LocaleText } from "@/components/locale-text";

export type SellerWorkspaceSection = "dashboard" | "products" | "orders" | "finance";

const destinations: Array<{ id: SellerWorkspaceSection; href: string; labelId: string; labelEn: string }> = [
  { id: "dashboard", href: "/seller/dashboard", labelId: "Ringkasan", labelEn: "Overview" },
  { id: "products", href: "/seller/listings", labelId: "Produk & stok", labelEn: "Products & stock" },
  { id: "orders", href: "/seller/orders", labelId: "Pesanan & pengiriman", labelEn: "Orders & shipping" },
  { id: "finance", href: "/seller/finance", labelId: "Keuangan & settlement", labelEn: "Finance & settlements" },
];

export function SellerWorkspaceNav({ active }: { active: SellerWorkspaceSection }) {
  return <nav aria-label="Navigasi operasional Seller" className="border-b border-gray-200 bg-white shadow-sm">
    <div className="mx-auto max-w-6xl overflow-x-auto px-4 sm:px-6">
      <ul className="flex min-w-max gap-1 py-2">
        {destinations.map((destination) => {
          const isActive = destination.id === active;
          return <li key={destination.id}>
            <Link href={destination.href} aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${isActive ? "bg-sky-50 text-sky-900" : "text-gray-600 hover:bg-gray-100 hover:text-gray-950"}`}>
              <LocaleText id={destination.labelId} en={destination.labelEn} />
            </Link>
          </li>;
        })}
      </ul>
    </div>
  </nav>;
}
