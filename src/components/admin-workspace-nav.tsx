"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, Package, Store } from "lucide-react";

const navigation = [
  { label: "Dasbor", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Katalog produk", href: "/admin/catalog", icon: Package },
  { label: "Verifikasi pembayaran", href: "/admin/payments", icon: Activity },
  { label: "Mitra penjual", href: "/admin/seller-verifications", icon: Store },
];

export function AdminWorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi Admin" className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        {navigation.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${active ? "bg-sky-50 text-sky-700 ring-1 ring-sky-100" : "text-gray-600 hover:bg-gray-50 hover:text-gray-950"}`}>
              <Icon size={16} />{item.label}
              {active && <span className="sr-only">Halaman aktif</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
