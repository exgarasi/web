"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";

type Store = { id: string; name: string; status: string };
type Verification = { id: string; store_id: string; store_name: string; verification_type: string; status: string; review_note: string | null; submitted_at: string; has_document?: boolean };
const MAX_VERIFICATION_FILE_SIZE = 10 * 1024 * 1024;

export function SellerVerificationForm({ stores }: { stores: Store[] }) {
  const {locale}=useLocale(); const id=locale==="id";
  const [items,setItems] = useState<Verification[]>([]);
  const [storeId,setStoreId] = useState(stores.find((s)=>s.status==="invited"||s.status==="pending_review")?.id ?? "");
  const [kind,setKind] = useState("individual");
  const [file,setFile] = useState<File|null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [pendingVerificationIds,setPendingVerificationIds] = useState<Record<string,string>>({});
  const [submittedStoreIds,setSubmittedStoreIds] = useState<string[]>([]);

  async function refresh() {
    try {
      const response = await fetch("/api/seller/verifications",{cache:"no-store"});
      if (!response.ok) return [];
      const data = await response.json() as { verifications: Verification[] };
      setItems(data.verifications);
      return data.verifications;
    } catch {
      return [];
    }
  }
  useEffect(() => {
    let cancelled=false;
    fetch("/api/seller/verifications",{cache:"no-store"})
      .then(async (response)=>response.ok?await response.json() as {verifications:Verification[]}:null)
      .then((data)=>{if(!cancelled&&data)setItems(data.verifications);})
      .catch(()=>{});
    return ()=>{cancelled=true;};
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!file){setMessage(id?"Unggah dokumen identitas atau legalitas toko terlebih dahulu.":"Upload your identity or business document first.");return;}
    if(file.size<=0||file.size>MAX_VERIFICATION_FILE_SIZE){setMessage(id?"Ukuran dokumen harus lebih dari 0 dan maksimal 10 MB.":"The document must be larger than 0 and no more than 10 MB.");return;}
    setBusy(true); setMessage("");
    let verificationId=pendingVerificationIds[storeId]??items.find((item)=>item.store_id===storeId&&item.status==="pending"&&!item.has_document)?.id??"";
    try {
      if(!verificationId){
        const response = await fetch("/api/seller/verifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({storeId,verificationType:kind})});
        const data = await response.json() as {verification?:{id:string};error?:string};
        if (!response.ok || !data.verification?.id) throw new Error(data.error ?? (id?"Pengajuan gagal.":"Application failed."));
        verificationId=data.verification.id;
        setPendingVerificationIds((current)=>({...current,[storeId]:verificationId}));
      }
      const form=new FormData();
      form.set("verificationId",verificationId);
      form.set("file",file);
      const upload=await fetch("/api/seller/verifications/document",{method:"POST",body:form});
      const uploadData=await upload.json() as {error?:string;message?:string};
      if(!upload.ok) throw new Error(uploadData.error??(id?"Dokumen gagal diunggah. Silakan coba lagi.":"Document upload failed. Please try again."));
      setMessage(id?"Pengajuan dan dokumen berhasil dikirim. Toko menunggu pemeriksaan admin.":"Application and document submitted. Your store is awaiting admin review.");
      setSubmittedStoreIds((current)=>current.includes(storeId)?current:[...current,storeId]);
      setPendingVerificationIds((current)=>{const next={...current};delete next[storeId];return next;});
      setFile(null);
      const input=document.getElementById("seller-verification-file") as HTMLInputElement|null;
      if(input) input.value="";
      await refresh();
    } catch(error) {
      const detail=error instanceof Error?error.message:id?"Terjadi kesalahan.":"Something went wrong.";
      setMessage(verificationId
        ? id?`${detail} Pengajuan tersimpan; coba lagi untuk mengunggah ke pengajuan yang sama.`:`${detail} Your application is saved; retrying will upload to the same application.`
        : detail);
      if(!verificationId){
        const currentItems=await refresh();
        const pending=currentItems.find((item)=>item.store_id===storeId&&item.status==="pending"&&!item.has_document);
        if(pending) setPendingVerificationIds((current)=>({...current,[storeId]:pending.id}));
      }
    }
    finally { setBusy(false); }
  }

  const eligible = stores.filter((s)=>s.status==="invited"||s.status==="pending_review");
  const eligibleToSubmit = eligible.filter((store)=>!submittedStoreIds.includes(store.id)&&!items.some((item)=>item.store_id===store.id&&item.status==="pending"&&item.has_document));
  const currentPending=items.find((item)=>item.store_id===storeId&&item.status==="pending"&&!item.has_document);
  const verificationTypeLocked=Boolean(pendingVerificationIds[storeId]||currentPending);
  return <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">{id?"Seller onboarding":"Seller onboarding"}</p><h2 className="mt-2 text-xl font-bold">{id?"Verifikasi toko":"Store verification"}</h2><p className="mt-1 text-sm text-gray-500">{id?"Lengkapi data dan unggah dokumen untuk pemeriksaan tim EXGARASI.":"Complete the details and upload documents for EXGARASI review."}</p></div>
    {eligibleToSubmit.length>0 && <form onSubmit={submit} className="mt-5 grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-600">{id?"Pilih toko":"Select store"}<select value={storeId} onChange={(e)=>setStoreId(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm">{eligibleToSubmit.map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-xs font-semibold text-gray-600">{id?"Jenis penjual":"Seller type"}<select value={currentPending?.verification_type??kind} disabled={verificationTypeLocked} onChange={(e)=>setKind(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm disabled:bg-gray-100"><option value="individual">{id?"Perorangan (KTP)":"Individual (ID card)"}</option><option value="business">{id?"Badan usaha (NIB/dokumen usaha)":"Business (business registration)"}</option></select></label>
      </div>
      <label className="text-xs font-semibold text-gray-600">{id?"Dokumen verifikasi":"Verification document"} <input id="seller-verification-file" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(e)=>setFile(e.target.files?.[0]??null)} className="mt-2 block w-full rounded-xl border border-gray-200 p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary file:text-white file:px-3 file:py-2"/><span className="mt-1 block text-xs font-normal text-gray-400">{id?"PDF, JPG, PNG, WebP · maksimal 10 MB. Pastikan dokumen terbaca jelas.":"PDF, JPG, PNG, WebP · up to 10 MB. Make sure the document is readable."}</span></label>
      <button disabled={busy||!storeId||!file} className="justify-self-start rounded-xl bg-brand-primary px-5 py-3 text-sm font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{busy?id?"Mengirim pengajuan…":"Sending application…":pendingVerificationIds[storeId]||currentPending?id?"Unggah dokumen lagi":"Retry document upload":id?"Kirim pengajuan & dokumen":"Submit application & document"}</button>
    </form>}
    {eligible.length>0&&eligibleToSubmit.length===0&&<p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{id?"Pengajuan verifikasi sudah dikirim. Tunggu hasil pemeriksaan admin.":"Your verification has been submitted. Please wait for admin review."}</p>}
    {message && <p role="status" className="mt-3 text-sm text-sky-700">{message}</p>}
    <div className="mt-5 divide-y divide-gray-100">{items.map((item)=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{item.store_name}</p><p className="text-xs text-gray-500">{id?(item.verification_type==="business"?"Badan usaha":"Perorangan"):(item.verification_type==="business"?"Business":"Individual")} · {new Date(item.submitted_at).toLocaleDateString("id-ID")} · {id?(item.has_document?"Dokumen tersimpan":"Dokumen belum ada"):(item.has_document?"Document stored":"Document missing")}</p>{item.review_note&&<p className="mt-1 text-xs text-gray-500">{id?"Catatan admin:":"Admin note:"} {item.review_note}</p>}</div><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold">{id?(item.status==="pending"?"Menunggu":item.status==="approved"?"Disetujui":"Ditolak"):(item.status==="pending"?"Pending":item.status==="approved"?"Approved":"Rejected")}</span></div>)}</div>
    <p className="mt-4 text-xs leading-5 text-gray-400">{id?"Dokumen disimpan dalam bucket privat. Hanya admin berwenang yang dapat membuka pratinjau sementara untuk proses verifikasi.":"Documents are stored privately. Only authorized admins can open a temporary preview for verification."}</p>
  </section>;
}

