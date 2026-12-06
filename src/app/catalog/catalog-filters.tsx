"use client";

import { Search } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { MarketplaceSearchInput } from "@/components/marketplace-search-input";
import { getCatalogFilterCopy } from "@/lib/catalog-filter-copy";
import type { CatalogFilters } from "@/lib/catalog-query";

export function CatalogFiltersForm({ filters }: { filters: CatalogFilters }) {
  const { locale } = useLocale();
  const copy = getCatalogFilterCopy(locale);

  return <form action="/catalog" className="flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-[#dfe5eb] bg-[#f8fafc] p-2 focus-within:border-[#0099ff] focus-within:bg-white">
    <div className="flex min-w-[220px] flex-1 items-center">
      <Search aria-hidden="true" className="ml-2 shrink-0 text-[#9aa4b2]" size={17} />
      <MarketplaceSearchInput name="q" defaultValue={filters.q} />
    </div>
    {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
    <select name="currency" defaultValue={filters.currency} aria-label={copy.currency} className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
      <option value="">{copy.allCurrencies}</option>
      <option value="IDR">IDR</option>
      <option value="USD">USD</option>
    </select>
    <select name="type" defaultValue={filters.type} aria-label={copy.productType} className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
      <option value="">{copy.allTypes}</option>
      {copy.productTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
    <select name="condition" defaultValue={filters.condition} aria-label={copy.condition} className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
      <option value="">{copy.allConditions}</option>
      <option value="new">{copy.new}</option>
      <option value="used">{copy.used}</option>
      <option value="refurbished">{copy.refurbished}</option>
    </select>
    <select name="availability" defaultValue={filters.availability} aria-label={copy.availability} className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
      <option value="all">{copy.allStock}</option>
      <option value="in_stock">{copy.inStock}</option>
      <option value="out_of_stock">{copy.outOfStock}</option>
    </select>
    <select name="sort" defaultValue={filters.sort} aria-label={copy.sort} className="min-h-10 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
      <option value="newest">{copy.newest}</option>
      <option value="price_low_high" disabled={!filters.currency}>{copy.priceLowToHigh}</option>
      <option value="price_high_low" disabled={!filters.currency}>{copy.priceHighToLow}</option>
    </select>
    <button className="rounded-lg bg-[#111318] px-4 py-3 text-[11px] font-bold text-white transition hover:bg-[#0099ff]">{copy.search}</button>
  </form>;
}
