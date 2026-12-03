"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, CarFront, LayoutDashboard, LogOut, Store, ShoppingCart, ClipboardList } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { LanguageSwitcher, useLocale } from "@/components/locale-provider";

type AccountHeaderProps = {
  name: string;
  email: string;
  roles?: string[];
  active?: "account" | "seller" | "admin";
};

export function AccountHeader({ name, email, roles = [], active = "account" }: AccountHeaderProps) {
  const {locale}=useLocale(); const id=locale==="id";
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = roles.some((role) => ["admin", "super_admin", "finance", "moderator"].includes(role));
  const sellerWorkspace = active === "seller";
  const adminWorkspace = active === "admin";
  const portalHome = sellerWorkspace ? "/seller/dashboard" : adminWorkspace ? "/admin/dashboard" : "https://exgarasi.id";
  const portalLabel = sellerWorkspace ? "Seller Center" : adminWorkspace ? "Admin Center" : id ? "Beranda EXGARASI" : "EXGARASI home";

  async function handleSignOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await signOut();
      if (result.error) throw new Error(result.error.message || "Logout failed");
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setError(id ? "Logout gagal. Periksa koneksi lalu coba lagi." : "Could not log out. Check your connection and try again.");
      setBusy(false);
    }
  }

  const isCurrent = (key: string) => {
    if (key === "marketplace") return pathname === "/catalog" || pathname.startsWith("/catalog/");
    if (key === "cart") return pathname === "/cart" || pathname.startsWith("/cart/");
    if (key === "orders") return pathname === "/orders" || pathname.startsWith("/orders/");
    if (key === "account") return pathname === "/account" || pathname.startsWith("/account/");
    if (key === "seller") return pathname === "/seller" || pathname.startsWith("/seller/");
    if (key === "admin") return pathname === "/admin" || pathname.startsWith("/admin/");
    return active === key;
  };
  const navClass = (key: string) =>
    `inline-flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0099ff] focus-visible:ring-offset-2 ${isCurrent(key) ? "bg-[#eaf6ff] text-[#006fbd]" : "text-[#596273] hover:bg-[#f1f6fb] hover:text-[#006fbd]"}`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#e5eaf0] bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[72px] max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href={portalHome} aria-label={portalLabel} className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111318] text-xs font-black text-white">EX</span>
          <span className="text-[16px] font-black tracking-[.14em] text-[#111318]">EXGARASI<span className="text-[#0099ff]">.</span></span>
        </Link>
        <nav aria-label={sellerWorkspace ? "Navigasi Seller Center" : adminWorkspace ? "Navigasi Admin Center" : "Navigasi akun"} className="order-3 flex w-full flex-wrap items-center gap-1 border-t border-[#edf0f4] pt-2 sm:order-2 sm:w-auto sm:border-0 sm:pt-0">
          {sellerWorkspace ? (
            <Link href="/seller/dashboard" aria-current={isCurrent("seller") ? "page" : undefined} className={navClass("seller")}><Store size={16} strokeWidth={2}/><span>Seller Center</span></Link>
          ) : adminWorkspace ? (
            <Link href="/admin/dashboard" aria-current={isCurrent("admin") ? "page" : undefined} className={navClass("admin")}><LayoutDashboard size={16} strokeWidth={2}/><span>Admin Center</span></Link>
          ) : <>
            <Link href="/catalog" aria-current={isCurrent("marketplace") ? "page" : undefined} className={navClass("marketplace")}><CarFront size={16} strokeWidth={2}/><span>Marketplace</span><ArrowUpRight size={12}/></Link>
            <Link href="/cart" aria-current={isCurrent("cart") ? "page" : undefined} className={navClass("cart")}><ShoppingCart size={16} strokeWidth={2}/><span>{id?"Keranjang":"Cart"}</span></Link>
            <Link href="/orders" aria-current={isCurrent("orders") ? "page" : undefined} className={navClass("orders")}><ClipboardList size={16} strokeWidth={2}/><span>{id?"Pesanan":"Orders"}</span></Link>
            <Link href="/account/dashboard" aria-current={isCurrent("account") ? "page" : undefined} className={navClass("account")}><LayoutDashboard size={16} strokeWidth={2}/><span>{id?"Akun saya":"My account"}</span></Link>
            {roles.includes("seller") && <Link href="/seller/dashboard" aria-current={isCurrent("seller") ? "page" : undefined} className={navClass("seller")}><Store size={16} strokeWidth={2}/><span>Seller Center</span></Link>}
            {isAdmin && <Link href="/admin/dashboard" aria-current={isCurrent("admin") ? "page" : undefined} className={navClass("admin")}><LayoutDashboard size={16} strokeWidth={2}/><span>Admin</span></Link>}
          </>}
        </nav>
        <div className="order-2 flex min-w-0 flex-wrap items-center justify-end gap-2 sm:order-3 sm:gap-3">
          <LanguageSwitcher />
          <div className="hidden min-w-0 text-right sm:block">
            <p className="max-w-40 truncate text-xs font-bold text-[#202733]">{name || "EXGARASI member"}</p>
            <p className="max-w-40 truncate text-[10px] text-[#778293]">{email}</p>
          </div>
          <button type="button" onClick={handleSignOut} disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#d8e0e8] bg-white px-3.5 text-xs font-bold text-[#344054] shadow-sm transition hover:border-[#0099ff] hover:bg-[#eaf6ff] hover:text-[#006fbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0099ff] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60" aria-label={id?"Keluar dari akun":"Log out"}>
            <LogOut size={16} strokeWidth={2.2}/><span>{busy ? (id?"Keluar...":"Logging out...") : (id?"Keluar":"Log out")}</span>
          </button>
        </div>
        {error && <p role="alert" className="order-4 w-full rounded-lg border border-[#b8e1ff] bg-[#eaf6ff] px-3 py-2 text-xs font-medium text-[#006fbd]">{error}</p>}
      </div>
    </header>
  );
}
