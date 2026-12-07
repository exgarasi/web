"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LanguageSwitcher, useLocale } from "@/components/locale-provider";
import { OrderItemsView } from "./order-items-view";

type OrderState = {
  order_id: string; order_number: string; total_amount: number | string; shipping_amount: number | string;
  shipping_confirmed_at: string | null; currency: string; order_status: string;
  payment_id: string; payment_method: string; payment_status: string;
  proof_status: string | null; review_note: string | null;
  fulfillment: {
    sub_order_number: string;
    status: string;
    shipments: {
      courier_code: string;
      service_name: string | null;
      tracking_number: string;
      status: string;
      shipped_at: string | null;
      events: { event_code: string; description: string; event_time: string }[];
    }[];
  }[];
};
type Instructions = {
  configured: boolean;
  instructions: { method: "manual_bank_transfer" | "manual_qris"; bank?: { name: string; accountName: string; accountNumber: string }; qrisImageUrl?: string };
};

const statusLabels: Record<string, [string, string]> = {
  pending_payment: ["Menunggu pembayaran", "Awaiting payment"], paid: ["Dibayar", "Paid"],
  awaiting_fulfillment: ["Menunggu diproses", "Awaiting fulfillment"], processing: ["Diproses", "Processing"],
  ready_to_ship: ["Siap dikirim", "Ready to ship"], partially_shipped: ["Sebagian dikirim", "Partially shipped"],
  shipped: ["Dikirim", "Shipped"], completed: ["Selesai", "Completed"], cancelled: ["Dibatalkan", "Cancelled"],
  refunded: ["Dikembalikan", "Refunded"], partially_refunded: ["Pengembalian sebagian", "Partially refunded"],
  pending: ["Menunggu verifikasi", "Pending review"], failed: ["Gagal", "Failed"], expired: ["Kedaluwarsa", "Expired"],
};
function statusLabel(value: string, id: boolean) {
  return statusLabels[value]?.[id ? 0 : 1] ?? value;
}


export function OrderPaymentView({orderId}:{orderId:string}) {
  const router=useRouter();
  const {locale,formatAmount}=useLocale(); const id=locale==="id";
  const money=(value:number|string,currency:string)=>formatAmount(Number(value),currency);
  const [order,setOrder]=useState<OrderState|null>(null);
  const [instructions,setInstructions]=useState<Instructions|null>(null);
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [orderLoading,setOrderLoading]=useState(true);
  const [orderLoadError,setOrderLoadError]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  const load=useCallback(async()=>{
    setOrderLoading(true);setOrderLoadError("");
    try {
      const response=await fetch("/api/payments/proof?orderId="+orderId,{cache:"no-store"});
      const payload=await response.json();
      if(response.status===401){router.replace("/sign-in?callbackURL="+encodeURIComponent("/orders/"+orderId));return;}
      if(!response.ok)throw new Error(payload.error||(id?"Gagal memuat pesanan.":"Could not load order."));
      setOrder(payload.order);
      const payment=payload.order.payment_method;
      const instructionsResponse=await fetch("/api/payments/instructions?method="+payment,{cache:"no-store"});
      if(instructionsResponse.ok)setInstructions(await instructionsResponse.json());
    } catch (loadError) {
      const message=loadError instanceof Error?loadError.message:(id?"Gagal memuat pesanan.":"Could not load order.");
      setOrderLoadError(message);
      throw loadError;
    } finally {
      setOrderLoading(false);
    }
  },[id,orderId,router]);

  useEffect(()=>{
    void Promise.resolve().then(load).catch(()=>undefined);
    const refresh = window.setInterval(() => {
      void load().catch(()=>undefined);
    }, 30_000);
    return () => window.clearInterval(refresh);
  },[load]);

  async function upload(){
    if(!order||!file)return;
    setBusy(true);setError("");setMessage("");
    try{
      const form=new FormData();
      form.set("orderId",order.order_id);form.set("paymentId",order.payment_id);form.set("file",file);
      const response=await fetch("/api/payments/proof",{method:"POST",body:form});
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||(id?"Gagal mengirim bukti pembayaran.":"Could not upload payment proof."));
      setMessage(payload.message||(id?"Bukti pembayaran terkirim.":"Payment proof uploaded."));setFile(null);void load().catch(()=>undefined);
    }catch(e){setError(e instanceof Error?e.message:id?"Gagal mengirim bukti pembayaran.":"Could not upload payment proof.");}
    finally{setBusy(false);}
  }

  if(!order)return <main className="mx-auto max-w-2xl rounded-2xl border bg-white p-6 text-center text-sm text-[#667085] sm:p-10">
    {orderLoading?<p role="status">{id?"Memuat detail pesanan...":"Loading order details..."}</p>:<div role="alert">
      <p>{orderLoadError||(id?"Detail pesanan belum dapat dimuat.":"Order details could not be loaded.")}</p>
      <button type="button" onClick={()=>void load().catch(()=>undefined)} className="mt-4 min-h-11 rounded-xl bg-[#001424] px-5 py-2.5 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">{id?"Coba lagi":"Try again"}</button>
    </div>}
  </main>;

  return <main className="mx-auto max-w-2xl space-y-5">
    <div className="flex justify-end"><LanguageSwitcher /></div>
    <section className="rounded-3xl border border-[#e5eaf0] bg-white p-7">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-[#168cf0]">{id?"Detail pesanan":"Order details"}</p>
      <h1 className="mt-2 text-2xl font-black">{order.order_number}</h1>
      <p className="mt-3 text-sm text-[#667085]">{id?"Status pesanan:":"Order status:"} <strong className="text-[#202733]">{statusLabel(order.order_status,id)}</strong></p>
      <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
        <p>Ongkos kirim: <strong>{order.shipping_confirmed_at?money(order.shipping_amount,order.currency):id?"Menunggu konfirmasi":"Awaiting confirmation"}</strong></p>
        <p>Total akhir: <strong>{money(order.total_amount,order.currency)}</strong></p>
      </div>
      <button type="button" disabled={orderLoading} onClick={()=>void load().catch(()=>undefined)} className="mt-4 min-h-10 rounded-full bg-[#001424] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-wait disabled:bg-[#52606c] disabled:text-white">{orderLoading?(id?"Memperbarui…":"Refreshing…"):(id?"Perbarui status pesanan":"Refresh order status")}</button>
      {orderLoadError?<div role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{orderLoadError}</p><button type="button" onClick={()=>void load().catch(()=>undefined)} className="mt-2 rounded-full bg-[#001424] px-4 py-2 font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">{id?"Coba lagi":"Retry"}</button></div>:null}
    </section>
    <OrderItemsView orderId={order.order_id} currency={order.currency} />
    {order.fulfillment?.length ? <section className="rounded-3xl border border-[#e5eaf0] bg-white p-7">
      <h2 className="text-lg font-black">{id ? "Pengiriman & tracking" : "Shipping & tracking"}</h2>
      <div className="mt-4 space-y-4">
        {order.fulfillment.map((subOrder) => <div key={subOrder.sub_order_number} className="rounded-2xl bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">{subOrder.sub_order_number}</p>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">{statusLabel(subOrder.status,id)}</span>
          </div>
          {subOrder.shipments.length === 0 ? <p className="mt-3 text-xs text-[#667085]">{id ? "Seller sedang menyiapkan pesanan Anda." : "The seller is preparing your order."}</p>
          : subOrder.shipments.map((shipment, index) => <div key={shipment.tracking_number + index} className="mt-3 border-t border-slate-200 pt-3">
            <p className="text-sm font-semibold">{shipment.courier_code.toUpperCase()} {shipment.service_name || ""}</p>
            <p className="mt-1 select-all font-mono text-sm">{shipment.tracking_number}</p>
            <p className="mt-1 text-xs text-[#667085]">{id ? "Status:" : "Status:"} {statusLabel(shipment.status,id)}</p>
            {shipment.events.length ? <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
              {shipment.events.map((event, eventIndex) => <li key={event.event_code + event.event_time + eventIndex}>
                <p className="text-xs font-semibold text-[#344054]">{event.description}</p>
                <p className="mt-1 text-[11px] text-[#667085]">{new Date(event.event_time).toLocaleString(id ? "id-ID" : "en-US")}</p>
              </li>)}
            </ol> : null}
          </div>)}
        </div>)}
      </div>
    </section> : null}
    <section className="rounded-3xl border border-[#e5eaf0] bg-white p-7">
      <h2 className="text-lg font-black">{id?"Pembayaran":"Payment"}</h2>
      {order.payment_status==="paid"?<p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{id?"Pembayaran telah diverifikasi. Pesanan Anda sudah lunas.":"Payment verified. Your order is fully paid."}</p>
      :order.order_status!=="pending_payment"?<p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">{id?"Pesanan ini tidak lagi menunggu pembayaran. Hubungi admin EXGARASI jika Anda memerlukan bantuan.":"This order is no longer awaiting payment. Contact EXGARASI support if you need help."}</p>
      :order.proof_status==="pending"?<p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{id?"Bukti pembayaran telah diterima dan sedang diperiksa admin EXGARASI.":"Payment proof received and under review by EXGARASI."}</p>
      :!order.shipping_confirmed_at?<p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">{id?"Jangan melakukan pembayaran dahulu. Admin akan mengonfirmasi ongkos kirim dan total akhir. Tekan perbarui status setelah konfirmasi.":"Please do not pay yet. Admin will confirm shipping and the final total. Refresh the status after confirmation."}</p>
      :<div className="mt-4 space-y-4">
        {instructions?.configured&&instructions.instructions.method==="manual_bank_transfer"&&instructions.instructions.bank?<div className="rounded-xl bg-slate-50 p-4 text-sm"><p>Bank: <strong>{instructions.instructions.bank.name}</strong></p><p className="mt-2">{id?"Atas nama:":"Account name:"} <strong>{instructions.instructions.bank.accountName}</strong></p><p className="mt-2">{id?"Nomor rekening:":"Account number:"} <strong className="select-all">{instructions.instructions.bank.accountNumber}</strong></p></div>
        :instructions?.configured&&instructions.instructions.method==="manual_qris"&&instructions.instructions.qrisImageUrl?<Image src={instructions.instructions.qrisImageUrl} alt="QRIS EXGARASI" width={640} height={640} unoptimized className="mx-auto max-h-72 rounded-xl object-contain"/>
        :<p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{id?"Instruksi pembayaran resmi belum dikonfigurasi. Jangan membayar sebelum instruksi tersedia.":"Official payment instructions are not configured yet. Do not pay until they are available."}</p>}
        {order.proof_status==="rejected"&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{id?"Bukti sebelumnya ditolak.":"Previous proof was rejected."} {order.review_note||(id?"Silakan unggah bukti yang benar.":"Please upload a valid proof.")}</p>}
        <p className="text-xs leading-5 text-[#667085]">{id?"Unggah bukti transfer atau pembayaran QRIS. Format JPG, PNG, WebP, maksimal 5 MB.":"Upload your bank transfer or QRIS receipt. JPG, PNG, or WebP, up to 5 MB."}</p>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)} className="block w-full text-sm"/>
        <button disabled={!file||busy||!instructions?.configured} onClick={()=>void upload()} className="w-full rounded-full bg-[#001424] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">{busy?(id?"Mengunggah...":"Uploading..."):(id?"Kirim bukti pembayaran":"Submit payment proof")}</button>
      </div>}
      {error&&<p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {message&&<p className="mt-4 text-sm text-emerald-700">{message}</p>}
    </section>
    <Link href="/catalog" className="block text-center text-sm font-semibold text-[#667085]">{id?"Kembali ke marketplace":"Back to marketplace"}</Link>
  </main>;
}
