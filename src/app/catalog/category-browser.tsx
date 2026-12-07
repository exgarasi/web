"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { buildCatalogHref, type CatalogFilters } from "@/lib/catalog-query";
import { resolveActiveCatalogRootSlug } from "@/lib/catalog-category";

type Category = { id: string; parentId: string | null; name: string; slug: string; children: { id: string; name: string; slug: string }[] };

export function CategoryBrowser({ categories, selected, rawCategory, filters, listingCounts }: { categories: Category[]; selected: string; rawCategory: string; filters: CatalogFilters; listingCounts: Record<string, number> }) {
  const router = useRouter();
  const activeSlug = resolveActiveCatalogRootSlug(categories, rawCategory, selected);
  const { locale } = useLocale();

  const visibleChildren: Record<string, string[]> = {
    mobil: ["mobil-sedan","mobil-suv","mobil-mpv","mobil-hatchback","mobil-coupe","mobil-wagon","mobil-pickup"],
    motor: ["motor-matic","motor-bebek","motor-sport","motor-naked","motor-trail","motor-cruiser"],
    "handphone-gadget": ["gadget-smartphone","gadget-tablet","gadget-laptop","gadget-smartwatch","gadget-kamera"],
    "hobi-collectible": ["diecast","hobi-rc","sepeda","hobi-koleksi","hobi-peralatan-olahraga"],
    "part-aksesori": ["part-mesin","part-transmisi","part-velg-ban","part-rem","part-suspensi","part-kelistrikan","part-eksterior","part-interior","part-audio","part-aksesori-lainnya"],
  };
  const active = categories.find((item) => item.slug === activeSlug);
  const children = active?.children.filter((child) => visibleChildren[active.slug]?.includes(child.slug)) ?? [];
  const label = (value: string) => {
    if (locale !== "en") return value;
    const translations: Record<string,string> = {
      Mobil:"Cars", Motor:"Motorcycles", "Handphone & Gadget":"Phones & Gadgets",
      "Hobi & Collectible":"Hobby & Collectibles", "Part & Aksesori":"Parts & Accessories",
      Sedan:"Sedan", SUV:"SUV", MPV:"MPV", Hatchback:"Hatchback", Coupe:"Coupe", Wagon:"Wagon", Pickup:"Pickup",
      Matic:"Automatic", Bebek:"Underbone", Sport:"Sport", Naked:"Naked", Trail:"Trail", Cruiser:"Cruiser",
      Smartphone:"Smartphone", Tablet:"Tablet", Laptop:"Laptop", Smartwatch:"Smartwatch", Kamera:"Camera",
      Diecast:"Diecast", RC:"RC", Sepeda:"Bicycles", Koleksi:"Collectibles", "Peralatan Olahraga":"Sports Equipment",
      Mesin:"Engine", Transmisi:"Transmission", "Velg & Ban":"Wheels & Tires", Rem:"Brakes", Suspensi:"Suspension",
      Kelistrikan:"Electrical", Eksterior:"Exterior", Interior:"Interior", Audio:"Audio", Aksesori:"Other Accessories",
      "Aksesori Otomotif":"Automotive Accessories", "Lifestyle Otomotif":"Automotive Lifestyle", "Suku Cadang":"Parts", Skuter:"Scooters"
    };
    return translations[value] ?? value;
  };
  return (
    <section className="mt-5 grid overflow-hidden rounded-2xl border border-[#dfe5eb] bg-white md:grid-cols-[minmax(260px,.9fr)_1.1fr]">
      <div className="border-b border-[#dfe5eb] md:border-b-0 md:border-r">
        <div className="border-b border-[#edf0f4] px-5 py-5"><h2 className="text-lg font-semibold">{locale === "id" ? "Kategori utama" : "Main categories"}</h2></div>
        <div className="p-3">
          <Link href={buildCatalogHref(filters, { category: "" })} className={`mb-1 flex w-full items-center rounded-xl px-4 py-3 text-left text-sm font-semibold bg-[#001424] !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] ${!selected ? "ring-2 ring-[#008eff]" : ""}`}>
            {locale === "id" ? "Semua kategori" : "All categories"}
          </Link>
          {categories.map((item) => (
            <button key={item.id} type="button" onClick={() => router.push(buildCatalogHref(filters, { category: item.slug }))} aria-pressed={activeSlug === item.slug}
              className={`flex w-full items-center justify-between rounded-xl bg-[#001424] px-4 py-3 text-left text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] ${activeSlug === item.slug ? "ring-2 ring-[#008eff]" : ""}`}>
              <span>{label(item.name)}</span><span className="text-xs text-white">{listingCounts[item.id] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="border-b border-[#edf0f4] px-5 py-5"><h2 className="text-lg font-semibold">{locale === "id" ? "Pilih subkategori" : "Choose a subcategory"}</h2><p className="mt-1 text-xs text-[#8993a1]">{active ? label(active.name) : ""}</p></div>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
          {children.map((child) => (
            <Link key={child.id} href={buildCatalogHref(filters, { category: child.slug })}
              className={`flex items-center justify-between gap-4 rounded-xl border border-[#001424] bg-[#001424] px-4 py-3 text-sm font-medium !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] ${selected === child.slug ? "ring-2 ring-[#008eff]" : ""}`}>
              <span>{label(child.name)}</span><span aria-label={`${listingCounts[child.id] ?? 0} ${locale === "id" ? "produk" : "listings"}`} className="text-xs text-[#98a2b3]">{listingCounts[child.id] ?? 0}</span>
            </Link>
          ))}
          {active && <Link href={buildCatalogHref(filters, { category: active.slug })} className="rounded-xl bg-[#001424] px-4 py-3 text-sm font-semibold !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">
            {locale === "id" ? `Semua ${active.name}` : `All ${label(active.name)}`}
          </Link>}
          {!children.length && active?.slug !== "catalog-diecast" && <p className="col-span-full px-2 py-6 text-sm text-[#8993a1]">{locale === "id" ? "Subkategori belum tersedia." : "No subcategories available yet."}</p>}
        </div>
      </div>
    </section>
  );
}

