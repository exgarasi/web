"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";

type Subcategory = { id: string; name: string; slug: string };
type Category = {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  children: Subcategory[];
};

const EN_LABELS: Record<string, string> = {
  Kendaraan: "Vehicles",
  "Merchandise & Apparel": "Merchandise & Apparel",
  "Hobby & Koleksi": "Hobby & Collectibles",
  "Aksesori & Part": "Accessories & Parts",
  Mobil: "Cars",
  Motor: "Motorcycles",
  Sepeda: "Bicycles",
  "Kendaraan Lainnya": "Other Vehicles",
  Kaos: "T-Shirts",
  Hoodie: "Hoodies",
  Topi: "Caps",
  Tas: "Bags",
  Helm: "Helmets",
  "Jaket Riding": "Riding Jackets",
  "Sarung Tangan": "Gloves",
  "Sepatu Riding": "Riding Shoes",
  "Tas Riding": "Riding Bags",
  "Jas Hujan": "Rainwear",
  "Safety Gear": "Safety Gear",
  "RC Car": "RC Cars",
  "RC Truck": "RC Trucks",
  "RC Motor": "RC Motorcycles",
  "RC Parts": "RC Parts",
  "Baterai & Charger": "Batteries & Chargers",
  Diorama: "Dioramas",
  "Track & Accessories": "Tracks & Accessories",
  "Diecast Mobil": "Diecast Cars",
  "Diecast Motor": "Diecast Motorcycles",
  "Truk & Bus": "Trucks & Buses",
  "Kendaraan Konstruksi": "Construction Vehicles",
  "Model Kit": "Model Kits",
  "Miniatur Lainnya": "Other Miniatures",
  Mesin: "Engines",
  Transmisi: "Transmissions",
  Kelistrikan: "Electrical",
  "Sistem Pengereman": "Braking Systems",
  "Suspensi & Kaki-kaki": "Suspension & Chassis",
  "Bodi & Eksterior": "Body & Exterior",
  Interior: "Interior",
  Knalpot: "Exhausts",
  "Filter & Pendingin": "Filters & Cooling",
  "Spare Part Lainnya": "Other Spare Parts",
  "Aksesori Interior": "Interior Accessories",
  "Aksesori Eksterior": "Exterior Accessories",
  "Velg & Ban": "Wheels & Tires",
  "Lampu & LED": "Lights & LEDs",
  "Audio & Elektronik": "Audio & Electronics",
  "Body Kit": "Body Kits",
  "Sticker & Decal": "Stickers & Decals",
  "Aksesori Motor": "Motorcycle Accessories",
  "Aksesori Mobil": "Car Accessories",
  "Perawatan & Detailing": "Care & Detailing",
};

export function CategoryBrowser({ categories, selected, search = "" }: { categories: Category[]; selected: string; search?: string }) {
  const router = useRouter();
  const { locale } = useLocale();
  const active = categories.find(
    (category) => category.slug === selected || category.children.some((child) => child.slug === selected),
  ) ?? categories[0];
  const activeSlug = active?.slug ?? "";
  const children = active?.children ?? [];
  const label = (value: string) => locale === "en" ? EN_LABELS[value] ?? value : value;
  const href = (slug?: string) => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (slug) params.set("category", slug);
    const query = params.toString();
    return query ? `/catalog?${query}` : "/catalog";
  };

  return (
    <section className="mt-5 grid overflow-hidden rounded-2xl border border-[#dfe5eb] bg-white md:grid-cols-[minmax(260px,.9fr)_1.1fr]">
      <div className="border-b border-[#dfe5eb] md:border-b-0 md:border-r">
        <div className="border-b border-[#edf0f4] px-5 py-5">
          <h2 className="text-lg font-semibold">{locale === "id" ? "Kategori utama" : "Main categories"}</h2>
        </div>
        <nav aria-label={locale === "id" ? "Kategori utama" : "Main categories"} className="p-3">
          <Link
            href={href()}
            aria-current={!selected ? "page" : undefined}
            className={`mb-1 flex w-full items-center rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${!selected ? "bg-[#111318] !text-white" : "text-[#344054] hover:bg-[#f3f7fb]"}`}
          >
            {locale === "id" ? "Semua kategori" : "All categories"}
          </Link>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => router.push(href(item.slug))}
              aria-pressed={activeSlug === item.slug}
              className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${activeSlug === item.slug ? "bg-[#eaf4ff] text-[#006fbd]" : "text-[#344054] hover:bg-[#f3f7fb]"}`}
            >
              <span>{label(item.name)}</span>
              <span className="text-xs text-[#98a2b3]">{item.children.length}</span>
            </button>
          ))}
        </nav>
      </div>
      <div>
        <div className="border-b border-[#edf0f4] px-5 py-5">
          <h2 className="text-lg font-semibold">{locale === "id" ? "Pilih subkategori" : "Choose a subcategory"}</h2>
          <p className="mt-1 text-xs text-[#8993a1]">{active ? label(active.name) : ""}</p>
        </div>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
          {children.map((child) => (
            <Link
              key={child.id}
              href={href(child.slug)}
              aria-current={selected === child.slug ? "page" : undefined}
              className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${selected === child.slug ? "border-[#0099ff] bg-[#eff8ff] text-[#006fbd]" : "border-[#e8edf2] text-[#344054] hover:border-[#0099ff] hover:bg-[#f8fbff]"}`}
            >
              {label(child.name)}
            </Link>
          ))}
          {active && (
            <Link
              href={href(active.slug)}
              aria-current={selected === active.slug ? "page" : undefined}
              className="rounded-xl border border-dashed border-[#cbd5df] px-4 py-3 text-sm font-semibold text-[#526071] hover:border-[#0099ff] hover:text-[#007fd6]"
            >
              {locale === "id" ? `Semua ${active.name}` : `All ${label(active.name)}`}
            </Link>
          )}
          {!children.length && (
            <p className="col-span-full px-2 py-6 text-sm text-[#8993a1]">
              {locale === "id" ? "Subkategori belum tersedia." : "No subcategories available yet."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
