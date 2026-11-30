"use client";

import { useState } from "react";

export function SellerWhatsAppVerification({ phone, verified }: { phone: string; verified: boolean }) {
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isVerified, setIsVerified] = useState(verified);

  async function requestCode() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/whatsapp/send", { method: "POST" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "OTP gagal dikirim.");
      setSent(true);
      setMessage("Kode verifikasi telah dikirim melalui WhatsApp. Kode berlaku 5 menit.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "OTP gagal dikirim.");
    } finally { setBusy(false); }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/whatsapp/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Verifikasi gagal.");
      setIsVerified(true); setSent(false); setCode("");
      setMessage("Nomor WhatsApp berhasil diverifikasi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Verifikasi gagal.");
    } finally { setBusy(false); }
  }

  return <section className="mt-6 rounded-2xl border border-sky-200 bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-bold tracking-[.18em] text-sky-600">SELLER SECURITY</p><h2 className="mt-2 text-xl font-bold">Verifikasi WhatsApp wajib</h2>
        <p className="mt-1 text-sm text-gray-500">Nomor kontak: {phone || "Belum diisi"}</p></div>
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${isVerified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{isVerified ? "Terverifikasi" : "Belum diverifikasi"}</span>
    </div>
    {!isVerified && <div className="mt-4">
      {!phone ? <p className="text-sm text-amber-700">Isi nomor WhatsApp di Informasi Pribadi terlebih dahulu.</p> :
        !sent ? <button type="button" disabled={busy} onClick={() => void requestCode()} className="rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Mengirim..." : "Kirim kode OTP WhatsApp"}</button> :
        <form onSubmit={verifyCode} className="flex flex-wrap gap-2">
          <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\\D/g, "").slice(0, 6))} placeholder="6 digit OTP" className="h-11 w-36 rounded-xl border px-3 text-center tracking-[.3em]" />
          <button disabled={busy || code.length !== 6} className="rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Memeriksa..." : "Verifikasi"}</button>
          <button type="button" disabled={busy} onClick={() => void requestCode()} className="rounded-xl border px-4 py-3 text-sm font-semibold">Kirim ulang</button>
        </form>}
    </div>}
    {message && <p role="status" className="mt-3 text-sm text-sky-700">{message}</p>}
    <p className="mt-3 text-xs leading-5 text-gray-400">Fitur Seller hanya dapat digunakan setelah WhatsApp terverifikasi dan verifikasi toko disetujui Admin.</p>
  </section>;
}
