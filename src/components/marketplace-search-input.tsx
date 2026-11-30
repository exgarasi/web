"use client";

import { useLocale } from "@/components/locale-provider";

export function MarketplaceSearchInput({ name, defaultValue }: { name: string; defaultValue: string }) {
  const {locale}=useLocale();
  return <input name={name} defaultValue={defaultValue} aria-label={locale==="id"?"Cari marketplace":"Search marketplace"} placeholder={locale==="id"?"Cari kendaraan, produk, merek, atau SKU...":"Search vehicles, listings, makes, or SKU..."} className="h-10 min-w-0 flex-1 bg-transparent px-3 text-[12px] outline-none placeholder:text-[#9aa4b2]"/>;
}
