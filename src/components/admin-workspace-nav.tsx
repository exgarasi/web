"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, Package, Store, ClipboardList, Boxes, ShoppingBag, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

const navigation = [
  { label: "Dasbor", labelEn: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Katalog produk", labelEn: "Product catalog", href: "/admin/catalog", icon: Package },
  { label: "Inventaris", labelEn: "Inventory", href: "/admin/inventory", icon: Boxes },
  { label: "Penjualan", labelEn: "Sales", href: "/admin/sales", icon: ShoppingBag },
  { label: "Pesanan", labelEn: "Orders", href: "/admin/orders", icon: ClipboardList },
  { label: "Pelanggan", labelEn: "Customers", href: "/admin/customers", icon: Users },
  { label: "Verifikasi pembayaran", labelEn: "Payment review", href: "/admin/payments", icon: Activity },
  { label: "Mitra penjual", labelEn: "Seller partners", href: "/admin/seller-verifications", icon: Store },
];

export function AdminWorkspaceNav() {
  const pathname = usePathname();
  const {locale}=useLocale(); const id=locale==="id";
  return (
    <nav aria-label="Navigasi Admin" className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        {navigation.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${active ? "bg-sky-50 text-sky-700 ring-1 ring-sky-100" : "text-gray-600 hover:bg-gray-50 hover:text-gray-950"}`}>
              <Icon size={16} />{id?item.label:item.labelEn}
              {active && <span className="sr-only">{id?"Halaman aktif":"Current page"}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
