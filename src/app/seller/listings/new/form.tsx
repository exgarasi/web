"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";

type Store = { id: string; name: string };
type VehicleBrand = { id: string; name: string; slug: string; country_code: string | null };
type Values = {
  storeId: string; productType: string; title: string; make: string; model: string;
  year: string; variant: string; mileageKm: string; transmission: string;
  fuelType: string; engineCapacityCc: string; bodyType: string; condition: string;
  priceAmount: string; stock: string; locationCity: string; documentStatus: string;
  description: string; negotiable: boolean;
};
const initial = (storeId: string): Values => ({
  storeId, productType: "cars", title: "", make: "", model: "", year: String(new Date().getFullYear()),
  variant: "", mileageKm: "0", transmission: "manual", fuelType: "gasoline",
  engineCapacityCc: "", bodyType: "sedan", condition: "used", priceAmount: "",
  stock: "1", locationCity: "", documentStatus: "complete", description: "", negotiable: true,
});

export function VehicleListingForm({ stores }: { stores: Store[] }) {
  const { locale } = useLocale();
  const id = locale === "id";
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial(stores[0]?.id ?? ""));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [created, setCreated] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [brands, setBrands] = useState<VehicleBrand[]>([]);
  const [brandId, setBrandId] = useState("");
  const [brandError, setBrandError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/vehicle-brands?type=" + values.productType, { cache: "no-store" })
      .then(async response => { const data = await response.json() as { brands?: VehicleBrand[]; error?: string }; if (!response.ok) throw new Error(data.error || "Brand gagal dimuat."); return data.brands ?? []; })
      .then(items => { if (active) { setBrands(items); setBrandId(current => items.some(item => item.id === current) ? current : ""); setBrandError(""); } })
      .catch(error => { if (active) { setBrands([]); setBrandId(""); setBrandError(error instanceof Error ? error.message : "Brand gagal dimuat."); } });
    return () => { active = false; };
  }, [values.productType]);

  const labels = id ? {
    store:"Toko", type:"Jenis kendaraan", title:"Judul iklan", make:"Merek", model:"Model",
    year:"Tahun", variant:"Varian / tipe", mileage:"Kilometer", transmission:"Transmisi",
    fuel:"Bahan bakar", engine:"Kapasitas mesin (cc)", body:"Bentuk kendaraan", condition:"Kondisi",
    price:"Harga (IDR)", stock:"Jumlah unit", location:"Lokasi kendaraan", documents:"Status dokumen",
    description:"Deskripsi", photos:"Foto kendaraan (1–5 foto)", negotiable:"Harga bisa dinegosiasikan", submit:"Simpan sebagai draft",
    note:"Listing akan ditinjau admin sebelum tampil di marketplace.", success:"Listing berhasil disimpan sebagai draft. Menunggu moderasi admin.",
  } : {
    store:"Store", type:"Vehicle type", title:"Listing title", make:"Make", model:"Model",
    year:"Year", variant:"Variant / trim", mileage:"Mileage (km)", transmission:"Transmission",
    fuel:"Fuel type", engine:"Engine capacity (cc)", body:"Body type", condition:"Condition",
    price:"Price (IDR)", stock:"Units available", location:"Vehicle location", documents:"Document status",
    description:"Description", photos:"Vehicle photos (1–5 images)", negotiable:"Price is negotiable", submit:"Save as draft",
    note:"Admin will review this listing before it appears in the marketplace.", success:"Listing saved as draft. Waiting for admin moderation.",
  };

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((old) => ({ ...old, [key]: value }));
  }
  function field<K extends keyof Values>(key: K, label: string, type = "text", required = true) {
    return <label className="block text-xs font-semibold text-[#475467]">{label}<input type={type} required={required} value={String(values[key])} onChange={(e)=>set(key,e.target.value as Values[K])} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm outline-none focus:border-[#168cf0]" /></label>;
  }
  function select<K extends keyof Values>(key: K, label: string, options: [string,string][]) {
    return <label className="block text-xs font-semibold text-[#475467]">{label}<select value={String(values[key])} onChange={(e)=>set(key,e.target.value as Values[K])} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm outline-none focus:border-[#168cf0]">{options.map(([value,text])=><option key={value} value={value}>{text}</option>)}</select></label>;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      let listingId = created;
      if (!listingId) {
        const response = await fetch("/api/seller/listings", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({...values,brandId,year:Number(values.year),mileageKm:Number(values.mileageKm),engineCapacityCc:values.engineCapacityCc===""?null:Number(values.engineCapacityCc),priceAmount:Number(values.priceAmount),stock:Number(values.stock),currency:"IDR"}),
        });
        const data = await response.json() as {listingId?:string;error?:string};
        if(!response.ok || !data.listingId) throw new Error(data.error || (id?"Gagal menyimpan listing.":"Could not save listing."));
        listingId = data.listingId;
        setCreated(listingId);
      }
      const uploadForm = new FormData();
      uploadForm.set("listingId", listingId);
      images.forEach(file => uploadForm.append("images", file));
      const upload = await fetch(`/api/seller/listings/${listingId}/images`, {method:"POST", body:uploadForm});
      const uploadData = await upload.json() as {uploaded?:number;error?:string};
      if (!upload.ok) throw new Error(uploadData.error || (id?"Listing tersimpan sebagai draft, tetapi foto gagal diunggah. Coba kirim ulang foto.":"Draft saved, but photo upload failed. Retry the photo upload."));
      setMessage(labels.success);
      router.refresh();
    } catch(error) {
      setMessage(error instanceof Error ? error.message : (id?"Terjadi kesalahan.":"Something went wrong."));
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="mt-8 space-y-7 rounded-3xl border border-[#e5eaf0] bg-white p-5 shadow-sm sm:p-8">
    <section><h2 className="text-sm font-bold">01 / {id?"Informasi iklan":"Listing information"}</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="block text-xs font-semibold text-[#475467]">{labels.store}<select value={values.storeId} onChange={e=>set("storeId",e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm">{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {select("productType",labels.type,[["cars",id?"Mobil":"Car"],["motorcycles",id?"Motor":"Motorcycle"],["bicycles",id?"Sepeda":"Bicycle"],["scooters",id?"Skuter":"Scooter"]])}
      <div className="sm:col-span-2">{field("title",labels.title)}</div>
      <label className="block text-xs font-semibold text-[#475467]">{labels.make}<select required value={brandId} onChange={e=>setBrandId(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#d0d5dd] bg-white px-3 text-sm"><option value="">{id?"Pilih merek kendaraan":"Select vehicle make"}</option>{brands.map(brand=><option key={brand.id} value={brand.id}>{brand.name}</option>)}</select>{brandError&&<span className="mt-1 block text-rose-700">{brandError}</span>}{!brandError&&brands.length===0&&<span className="mt-1 block text-gray-400">{id?"Brand belum tersedia untuk jenis ini.":"No brands available for this type."}</span>}</label>{field("model",labels.model)}{field("year",labels.year,"number")}{field("variant",labels.variant,"text",false)}
    </div></section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">02 / {id?"Spesifikasi kendaraan":"Vehicle specifications"}</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
      {field("mileageKm",labels.mileage,"number")}
      {select("transmission",labels.transmission,[["manual",id?"Manual":"Manual"],["automatic",id?"Otomatis":"Automatic"],["cvt","CVT"],["semi_automatic",id?"Semi otomatis":"Semi-automatic"],["other",id?"Lainnya":"Other"]])}
      {select("fuelType",labels.fuel,[["gasoline",id?"Bensin":"Gasoline"],["diesel","Diesel"],["electric",id?"Listrik":"Electric"],["hybrid","Hybrid"],["other",id?"Lainnya":"Other"]])}
      {field("engineCapacityCc",labels.engine,"number",false)}
      {select("bodyType",labels.body,[["sedan","Sedan"],["hatchback","Hatchback"],["suv","SUV"],["mpv","MPV"],["pickup","Pickup"],["coupe","Coupe"],["sport",id?"Sport":"Sport"],["underbone","Underbone"],["scooter","Scooter"],["naked","Naked"],["touring","Touring"],["other",id?"Lainnya":"Other"]])}
      {select("condition",labels.condition,[["new",id?"Baru":"New"],["used",id?"Bekas":"Used"],["refurbished",id?"Rekondisi":"Refurbished"]])}
      {field("locationCity",labels.location)}
      {select("documentStatus",labels.documents,[["complete",id?"Lengkap":"Complete"],["incomplete",id?"Tidak lengkap":"Incomplete"],["unknown",id?"Belum diketahui":"Unknown"]])}
    </div></section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">03 / {id?"Harga & ketersediaan":"Price & availability"}</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
      {field("priceAmount",labels.price,"number")}{field("stock",labels.stock,"number")}
      <label className="flex items-center gap-2 text-xs font-semibold text-[#475467] sm:col-span-2"><input type="checkbox" checked={values.negotiable} onChange={e=>set("negotiable",e.target.checked)} className="h-4 w-4 rounded border-gray-300"/>{labels.negotiable}</label>
    </div></section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">04 / {labels.photos}</h2><input type="file" accept="image/jpeg,image/png,image/webp" multiple required={!created} onChange={e=>setImages(Array.from(e.target.files??[]).slice(0,5))} className="mt-4 block w-full rounded-xl border border-[#d0d5dd] p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2"/><p className="mt-2 text-xs text-gray-500">{id?"JPG, PNG, WebP · maksimal 8 MB per foto. Pilih foto kendaraan dari beberapa sudut.":"JPG, PNG, WebP · up to 8 MB each. Add photos from multiple angles."}</p>{images.length>0&&<p className="mt-2 text-xs font-semibold text-sky-700">{images.length} {id?"foto dipilih":"photos selected"}</p>}</section>
    <section className="border-t border-[#edf0f3] pt-6"><h2 className="text-sm font-bold">05 / {labels.description}</h2><textarea value={values.description} onChange={e=>set("description",e.target.value)} rows={5} maxLength={5000} className="mt-4 w-full rounded-xl border border-[#d0d5dd] p-3 text-sm outline-none focus:border-[#168cf0]" placeholder={id?"Jelaskan kondisi, riwayat, dan keunggulan kendaraan...":"Describe condition, history, and key details..."}/></section>
    <div className="rounded-2xl bg-[#f4f8fc] p-4 text-xs leading-5 text-[#667085]">{labels.note}</div>
    {message&&<p role="status" className={created?"text-sm font-semibold text-emerald-700":"text-sm text-rose-700"}>{message}</p>}
    <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy||!stores.length||!brandId||(!created&&images.length===0)||images.length>5} className="rounded-full bg-[#111318] px-7 py-3.5 text-sm font-bold text-white transition hover:bg-[#168cf0] disabled:opacity-50">{busy?(id?"Menyimpan...":"Saving..."):created?(id?"Unggah foto & kirim ulang":"Upload photos & retry"):labels.submit}</button><Link href="/seller/dashboard" className="rounded-full border border-[#d0d5dd] px-7 py-3.5 text-sm font-semibold text-[#344054]">{id?"Batal":"Cancel"}</Link></div>
  </form>;
}
