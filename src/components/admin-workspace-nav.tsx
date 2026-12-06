"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, Package, Store, ClipboardList, Users, Tags, Percent, ScrollText, Settings2, Wallet, Boxes, ShoppingBag } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { roleHasPermission } from "@/lib/admin-role-permissions";

const navigation = [
  { label: "Dasbor", labelEn: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, permission: "dashboard.read" },
  { label: "Katalog produk", labelEn: "Product catalog", href: "/admin/catalog", icon: Package, permission: "catalog.read" },
  { label: "Inventaris", labelEn: "Inventory", href: "/admin/inventory", icon: Boxes, permission: "catalog.read" },
  { label: "Penjualan", labelEn: "Sales", href: "/admin/sales", icon: ShoppingBag, permission: "finance.read" },
  { label: "Pesanan", labelEn: "Orders", href: "/admin/orders", icon: ClipboardList, permission: "orders.read" },
  { label: "Verifikasi pembayaran", labelEn: "Payment review", href: "/admin/payments", icon: Activity, permission: "payments.verify" },
  { label: "Mitra penjual", labelEn: "Seller partners", href: "/admin/sellers", icon: Store, permission: "sellers.read" },
  { label: "Verifikasi seller", labelEn: "Seller verification", href: "/admin/seller-verifications", icon: Store, permission: "sellers.admin" },
  { label: "Pelanggan", labelEn: "Customers", href: "/admin/customers", icon: Users, permission: "users.manage" },
  { label: "Kategori", labelEn: "Categories", href: "/admin/categories", icon: Tags, permission: "catalog.read" },
  { label: "Komisi", labelEn: "Commissions", href: "/admin/commissions", icon: Percent, permission: "commission.manage" },
  { label: "Keuangan", labelEn: "Finance", href: "/admin/finance", icon: Wallet, permission: "finance.read" },
  { label: "Audit", labelEn: "Audit history", href: "/admin/audit", icon: ScrollText, permission: "audit.read" },
  { label: "Pengaturan", labelEn: "Settings", href: "/admin/settings", icon: Settings2, permission: "settings.manage" },
] as const;

export function AdminWorkspaceNav({ roles = [] }: { roles?: string[] }) {
  const pathname = usePathname();
  const {locale}=useLocale(); const id=locale==="id";
  return (
    <nav aria-label="Navigasi Admin" className="border-b border-gray-200 bg-white">
      <div role="group" tabIndex={0} aria-label={id ? "Tautan navigasi Admin. Gunakan tombol panah untuk menggulir bila menu tidak muat." : "Admin navigation links. Use arrow keys to scroll when the menu does not fit."} className="mx-auto flex max-w-7xl flex-nowrap gap-1 overflow-x-auto px-4 py-2 focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-600 sm:px-6 lg:flex-wrap lg:overflow-x-visible lg:px-8">
        {navigation.filter((item) => roles.some((role) => roleHasPermission(role, item.permission))).map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition focus-visible:scroll-mx-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${active ? "bg-sky-50 text-sky-700 ring-1 ring-sky-100" : "text-gray-600 hover:bg-gray-50 hover:text-gray-950"}`}>
              <Icon size={16} />{id?item.label:item.labelEn}
              {active && <span className="sr-only">{id?"Halaman aktif":"Current page"}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
