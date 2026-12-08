"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, ExternalLink, Store } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

type StoreProfile = {
  id: string;
  name: string;
  slug: string;
  status: string;
  storeType: string;
  approvedAt: string | null;
  description: string;
  supportPhone: string;
  photoUrl: string | null;
  canManageProfile: boolean;
};

function StoreProfileForm({ store }: { store: StoreProfile }) {
  const router = useRouter();
  const { locale } = useLocale();
  const id = locale === "id";
  const [description, setDescription] = useState(store.description);
  const [phone, setPhone] = useState(store.supportPhone);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const publicProfile = store.storeType === "partner" && store.status === "active" && store.approvedAt !== null;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const body = new FormData();
      body.set("storeId", store.id);
      body.set("description", description);
      body.set("supportPhone", phone);
      if (photo) body.set("photo", photo);
      const response = await fetch("/api/seller/stores/profile", { method: "POST", body });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? (id ? "Profil toko gagal disimpan." : "Could not save store profile."));
      setPhoto(null);
      const input = document.getElementById(`store-photo-${store.id}`) as HTMLInputElement | null;
      if (input) input.value = "";
      setMessage(id ? "Profil toko berhasil diperbarui." : "Store profile updated.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : id ? "Terjadi kesalahan." : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
    <div className="flex items-center gap-4">
      <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-slate-100 text-slate-400">
        {store.photoUrl
          ? <div role="img" aria-label={id ? `Foto profil ${store.name}` : `${store.name} profile photo`} className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url("${store.photoUrl}")` }} />
          : <Store size={25} aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-bold">{store.name}</h3>
        <p className="mt-1 text-xs text-gray-500">/{store.slug}</p>
        {publicProfile
          ? <Link href={`/stores/${store.slug}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline">{id ? "Lihat profil publik" : "View public profile"}<ExternalLink size={12}/></Link>
          : <p className="mt-2 text-xs text-amber-700">{id ? "Profil publik muncul setelah verifikasi disetujui." : "Public profile appears after verification is approved."}</p>}
      </div>
    </div>
    {store.canManageProfile ? <form onSubmit={save} className="mt-5 space-y-4 border-t border-gray-100 pt-5">
      <label className="block text-xs font-semibold text-gray-600">
        {id ? "Deskripsi toko" : "Store description"}
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={4} placeholder={id ? "Ceritakan tentang toko dan produk Anda" : "Tell buyers about your store and products"} className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
        <span className="mt-1 block font-normal text-gray-400">{id ? "Maksimal 2.000 karakter. Deskripsi tampil di profil publik toko." : "Up to 2,000 characters. This appears on your public store profile."}</span>
      </label>
      <label className="block text-xs font-semibold text-gray-600">
        {id ? "Nomor WhatsApp toko" : "Store WhatsApp number"}
        <input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+62 812 3456 7890" className="mt-2 h-11 w-full rounded-xl border border-gray-200 px-3 text-sm text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
        <span className="mt-1 block font-normal text-gray-400">{id ? "Nomor ini tampil di profil publik dan dapat dihubungi melalui WhatsApp." : "This number appears on your public profile and can be contacted on WhatsApp."}</span>
      </label>
      <label className="block text-xs font-semibold text-gray-600">
        {id ? "Foto profil seller" : "Seller profile photo"}
        <span className="mt-2 flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-medium text-gray-600">
          <Camera size={16} className="shrink-0 text-sky-600" />
          <span className="truncate">{photo?.name ?? (id ? "Pilih foto JPG, PNG, atau WebP" : "Choose a JPG, PNG, or WebP photo")}</span>
          <input id={`store-photo-${store.id}`} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} className="sr-only" />
        </span>
        <span className="mt-1 block font-normal text-gray-400">{id ? "Maksimal 5 MB. Foto lama tetap dipakai jika tidak memilih foto baru." : "Up to 5 MB. Your current photo stays if you do not choose a replacement."}</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="min-h-10 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-wait disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{busy ? (id ? "Menyimpan…" : "Saving…") : (id ? "Simpan profil" : "Save profile")}</button>
        {message ? <p role="status" aria-live="polite" className="text-xs text-gray-600">{message}</p> : null}
      </div>
    </form> : null}
  </article>;
}

export function StoreProfileManager({ stores }: { stores: StoreProfile[] }) {
  const { locale } = useLocale();
  const id = locale === "id";
  return <section className="mt-8">
    <div className="mb-4"><p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">{id ? "Profil publik" : "Public profile"}</p><h2 className="mt-1 text-xl font-bold">{id ? "Identitas & kontak toko" : "Store identity & contact"}</h2><p className="mt-1 text-sm text-gray-500">{id ? "Atur foto profil dan nomor WhatsApp yang akan terlihat oleh pembeli." : "Set the profile photo and WhatsApp number buyers will see."}</p></div>
    <div className="grid gap-4 lg:grid-cols-2">{stores.map((store) => <StoreProfileForm key={store.id} store={store} />)}</div>
  </section>;
}

