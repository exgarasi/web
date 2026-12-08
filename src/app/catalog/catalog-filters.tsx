"use client";

import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { MarketplaceSearchInput } from "@/components/marketplace-search-input";
import { getCatalogFilterCopy } from "@/lib/catalog-filter-copy";
import { buildCatalogHref, type CatalogFilters } from "@/lib/catalog-query";

export function CatalogFiltersForm({ filters }: { filters: CatalogFilters }) {
  const { locale } = useLocale();
  const copy = getCatalogFilterCopy(locale);
  const activeFilterCount = [
    filters.currency,
    filters.type,
    filters.condition,
    filters.availability !== "all" ? filters.availability : "",
  ].filter(Boolean).length;
  const clearFiltersHref = buildCatalogHref({ ...filters, currency: "", type: "", condition: "", availability: "all", sort: "newest" });

  return <form action="/catalog" className="w-full max-w-3xl rounded-xl border border-[#dfe5eb] bg-[#f8fafc] p-2 focus-within:border-[#0099ff] focus-within:bg-white">
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="flex min-w-0 flex-1 items-center rounded-lg border border-[#dfe5eb] bg-white">
        <Search aria-hidden="true" className="ml-3 shrink-0 text-[#9aa4b2]" size={17} />
        <MarketplaceSearchInput name="q" defaultValue={filters.q} />
        <button className="mr-1 rounded-md bg-[#001424] px-3 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{copy.search}</button>
      </div>
      <div className="flex gap-2">
        <select name="sort" defaultValue={filters.sort} aria-label={copy.sort} className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs sm:w-36 sm:flex-none">
          <option value="newest">{copy.newest}</option>
          <option value="price_low_high" disabled={!filters.currency}>{copy.priceLowToHigh}{filters.currency ? "" : ` (${copy.chooseListingCurrency})`}</option>
          <option value="price_high_low" disabled={!filters.currency}>{copy.priceHighToLow}{filters.currency ? "" : ` (${copy.chooseListingCurrency})`}</option>
        </select>
        <details className="relative min-w-0 flex-1 sm:flex-none">
          <summary aria-label={copy.filters} className="flex min-h-10 list-none cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#dfe5eb] bg-white px-3 text-xs font-semibold text-[#344054] hover:border-[#a9cdee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
            <SlidersHorizontal aria-hidden="true" size={15} />{copy.filters}
            {activeFilterCount > 0 ? <span aria-label={copy.filterCount(activeFilterCount)} className="grid h-5 min-w-5 place-items-center rounded-full bg-[#eaf6ff] px-1 text-[10px] font-bold text-[#087bd8]">{activeFilterCount}</span> : null}
          </summary>
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-[#dfe5eb] bg-white p-4 shadow-xl shadow-[#172b42]/10">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#475467]">{copy.listingCurrency}
                <select name="currency" defaultValue={filters.currency} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
                  <option value="">{copy.allCurrencies}</option>
                  <option value="IDR">IDR</option>
                  <option value="USD">USD</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#475467]">{copy.productType}
                <select name="type" defaultValue={filters.type} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
                  <option value="">{copy.allTypes}</option>
                  {copy.productTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#475467]">{copy.condition}
                <select name="condition" defaultValue={filters.condition} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
                  <option value="">{copy.allConditions}</option>
                  <option value="new">{copy.new}</option>
                  <option value="used">{copy.used}</option>
                  <option value="refurbished">{copy.refurbished}</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#475467]">{copy.availability}
                <select name="availability" defaultValue={filters.availability} className="mt-1.5 min-h-10 w-full rounded-lg border border-[#dfe5eb] bg-white px-2 text-xs">
                  <option value="all">{copy.allStock}</option>
                  <option value="in_stock">{copy.inStock}</option>
                  <option value="out_of_stock">{copy.outOfStock}</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#edf0f3] pt-3">
              {activeFilterCount > 0 ? <Link href={clearFiltersHref} className="text-xs font-semibold text-[#667085] underline underline-offset-2 hover:text-[#087bd8]">{copy.clearFilters}</Link> : <span />}
              <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{copy.applyFilters}</button>
            </div>
          </div>
        </details>
      </div>
    </div>
    {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
  </form>;
}
