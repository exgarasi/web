export type CatalogFilterLocale = "id" | "en";

const productTypeValues = ["cars", "motorcycles", "bicycles", "scooters", "diecast", "parts", "accessory", "lifestyle", "other"] as const;
type ProductType = typeof productTypeValues[number];

const productTypeLabels: Record<ProductType, [string, string]> = {
  cars: ["Mobil", "Cars"],
  motorcycles: ["Motor", "Motorcycles"],
  bicycles: ["Sepeda", "Bicycles"],
  scooters: ["Skuter", "Scooters"],
  diecast: ["Diecast", "Diecast"],
  parts: ["Suku cadang", "Parts"],
  accessory: ["Aksesori", "Accessories"],
  lifestyle: ["Gaya hidup", "Lifestyle"],
  other: ["Lainnya", "Other"],
};

export function getCatalogFilterCopy(locale: CatalogFilterLocale) {
  const id = locale === "id";
  const languageIndex = id ? 0 : 1;
  return {
    filters: id ? "Filter" : "Filters",
    filterCount: (count: number) => id ? `${count} aktif` : `${count} active`,
    applyFilters: id ? "Terapkan filter" : "Apply filters",
    clearFilters: id ? "Hapus filter" : "Clear filters",
    currency: id ? "Mata uang" : "Currency",
    listingCurrency: id ? "Mata uang listing" : "Listing currency",
    allCurrencies: id ? "Semua mata uang" : "All currencies",
    productType: id ? "Jenis produk" : "Product type",
    allTypes: id ? "Semua jenis" : "All types",
    productTypes: productTypeValues.map(value => ({ value, label: productTypeLabels[value][languageIndex] })),
    condition: id ? "Kondisi" : "Condition",
    allConditions: id ? "Semua kondisi" : "All conditions",
    new: id ? "Baru" : "New",
    used: id ? "Bekas" : "Used",
    refurbished: "Refurbished",
    availability: id ? "Ketersediaan stok" : "Stock availability",
    allStock: id ? "Semua stok" : "All stock",
    inStock: id ? "Tersedia" : "In stock",
    outOfStock: id ? "Habis" : "Out of stock",
    sort: id ? "Urutkan produk" : "Sort listings",
    newest: id ? "Terbaru" : "Newest",
    priceLowToHigh: id ? "Harga terendah" : "Price: low to high",
    priceHighToLow: id ? "Harga tertinggi" : "Price: high to low",
    chooseListingCurrency: id ? "pilih mata uang listing" : "choose a listing currency",
    search: id ? "Cari" : "Search",
  };
}
