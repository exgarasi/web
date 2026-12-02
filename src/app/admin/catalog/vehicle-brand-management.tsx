"use client";
import { useEffect, useState } from "react";
type Brand = { id: string; name: string; slug: string; country_code: string | null; vehicle_types: string[] };
const TYPES = [["cars","Mobil"],["motorcycles","Motor"],["commercial","Kendaraan niaga"],["bicycles","Sepeda"],["scooters","Skuter"]];
export function AdminVehicleBrandManagement() {
  const [brands,setBrands] = useState<Brand[]>([]);
  const [name,setName] = useState(""); const [slug,setSlug] = useState(""); const [country,setCountry] = useState("JP");
  const [types,setTypes] = useState<string[]>(["cars"]); const [editing,setEditing] = useState("");
  const [busy,setBusy] = useState(false); const [message,setMessage] = useState("");
  async function load() {
    try { const r=await fetch("/api/admin/vehicle-brands",{cache:"no-store"}); const d=await r.json() as {brands?:Brand[];error?:string}; if(!r.ok) throw new Error(d.error); setBrands(d.brands||[]); }
    catch(e) { setMessage(e instanceof Error?e.message:"Gagal memuat brand."); }
  }
  useEffect(()=>{void Promise.resolve().then(load);},[]);
  function reset(){setEditing("");setName("");setSlug("");setCountry("JP");setTypes(["cars"]);}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    try { const r=await fetch("/api/admin/vehicle-brands",{method:editing?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...(editing?{id:editing}:{}),name,slug,countryCode:country,vehicleTypes:types})}); const d=await r.json() as {error?:string}; if(!r.ok) throw new Error(d.error||"Gagal menyimpan brand."); reset();setMessage("Master brand berhasil disimpan.");await load(); }
    catch(e){setMessage(e instanceof Error?e.message:"Gagal menyimpan brand.");}finally{setBusy(false);}
  }
  const input="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm";
  const label="block text-xs font-semibold text-gray-700";
  return <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5">
    <h2 className="font-semibold">Master Brand Kendaraan</h2>
    <p className="mt-1 text-xs text-gray-500">Satu brand dapat memiliki beberapa jenis kendaraan. Scope kendaraan terpisah dari diecast dan spare part.</p>
    <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className={label}>Nama brand<input required value={name} onChange={e=>setName(e.target.value)} className={input} placeholder="Toyota"/></label>
      <label className={label}>Slug unik<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={e=>setSlug(e.target.value)} className={input} placeholder="toyota"/></label>
      <label className={label}>Kode negara<input required minLength={2} maxLength={2} value={country} onChange={e=>setCountry(e.target.value.toUpperCase())} className={input}/></label>
      <fieldset className="sm:col-span-2"><legend className={label}>Jenis kendaraan</legend><div className="mt-2 flex flex-wrap gap-4">
        {TYPES.map(([value,text])=><label key={value} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={types.includes(value)} onChange={()=>setTypes(old=>old.includes(value)?old.filter(x=>x!==value):[...old,value])}/>{text}</label>)}
      </div></fieldset>
      <div className="flex gap-2 sm:col-span-2"><button disabled={busy||!types.length} className="rounded-xl bg-gray-950 px-5 py-2.5 text-sm font-bold text-white">{busy?"Menyimpan…":editing?"Simpan perubahan":"Tambah brand"}</button>{editing&&<button type="button" onClick={reset} className="rounded-xl border px-4 py-2.5 text-sm">Batal</button>}</div>
    </form>
    {message&&<p role="status" className="mt-3 text-xs text-gray-600">{message}</p>}
    <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-gray-500"><th className="py-2">Brand</th><th>Jenis kendaraan</th><th>Slug</th><th/></tr></thead><tbody>
      {brands.map(b=><tr key={b.id} className="border-b last:border-0"><td className="py-3 font-semibold">{b.name}</td><td>{b.vehicle_types.map(v=>TYPES.find(t=>t[0]===v)?.[1]||v).join(", ")}</td><td className="text-gray-500">{b.slug}</td><td className="text-right"><button type="button" onClick={()=>{setEditing(b.id);setName(b.name);setSlug(b.slug);setCountry(b.country_code||"");setTypes(b.vehicle_types);}} className="font-semibold text-sky-700">Edit</button></td></tr>)}
    </tbody></table>{brands.length===0&&<p className="py-4 text-xs text-gray-500">Data brand belum tersedia. Migration 0046 perlu diterapkan setelah rekonsiliasi.</p>}</div>
  </section>;
}
