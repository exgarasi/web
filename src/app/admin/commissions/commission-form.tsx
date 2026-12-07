"use client";

import { useState } from "react";

type Target = { id: string; name: string };
type Rule = { id: string; category_name: string | null; rate_bps: number; fixed_fee_amount: number; effective_from: string; effective_until: string | null; is_active: boolean };

export function CommissionForm({ sellers, categories, rules, canEdit }: { sellers: Target[]; categories: Target[]; rules: Rule[]; canEdit: boolean }) {
  const [scope, setScope] = useState("global");
  const [targetId, setTargetId] = useState("");
  const [rate, setRate] = useState("");
  const [fee, setFee] = useState("0");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/commissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scope, targetId, rateBps: Math.round(Number(rate) * 100), fixedFee: scope === "seller" ? 0 : Number(fee) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan.");
      setMessage("Aturan komisi disimpan dan dicatat di audit history."); location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyimpan."); }
    finally { setBusy(false); }
  }

  return <>
    {canEdit ? <form onSubmit={submit} className="mt-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs font-semibold">Cakupan<select className="mt-2 w-full rounded-lg border border-gray-300 p-2.5" value={scope} onChange={(event) => { setScope(event.target.value); setTargetId(""); }}><option value="global">Global (partner)</option><option value="category">Kategori</option><option value="seller">Seller</option></select></label>
      {scope !== "global" && <label className="text-xs font-semibold">{scope === "seller" ? "Seller" : "Kategori"}<select required className="mt-2 w-full rounded-lg border border-gray-300 p-2.5" value={targetId} onChange={(event) => setTargetId(event.target.value)}><option value="">Pilih…</option>{(scope === "seller" ? sellers : categories).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      <label className="text-xs font-semibold">Komisi (%)<input required type="number" min="0" max="100" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} className="mt-2 w-full rounded-lg border border-gray-300 p-2.5" placeholder="Isi tarif yang disepakati" /></label>
      {scope !== "seller" && <label className="text-xs font-semibold">Biaya tetap (IDR)<input type="number" min="0" step="1" value={fee} onChange={(event) => setFee(event.target.value)} className="mt-2 w-full rounded-lg border border-gray-300 p-2.5" /></label>}
      <button disabled={busy} className="self-end rounded-lg bg-[#001424] px-4 py-3 text-sm font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Menyimpan…" : "Simpan aturan"}</button>
      <p className="text-xs text-gray-500 sm:col-span-2 lg:col-span-5">Perubahan berlaku untuk order baru sejak disimpan. Order terdahulu memakai snapshot komisi yang sudah tercatat.</p>
      {message && <p role="status" className="text-sm sm:col-span-2 lg:col-span-5">{message}</p>}
    </form> : <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Akses lihat saja. Perubahan tarif memerlukan role Admin atau Super Admin yang didukung database.</p>}
    <div className="mt-6 overflow-x-auto rounded-2xl border border-gray-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-4">Cakupan</th><th className="p-4">Tarif</th><th className="p-4">Biaya tetap</th><th className="p-4">Berlaku sejak</th><th className="p-4">Status</th></tr></thead><tbody>{rules.map((rule) => <tr key={rule.id} className="border-t"><td className="p-4">{rule.category_name ? `Kategori · ${rule.category_name}` : "Global · Partner"}</td><td className="p-4">{(Number(rule.rate_bps) / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%</td><td className="p-4">Rp{Number(rule.fixed_fee_amount).toLocaleString("id-ID")}</td><td className="p-4">{new Date(rule.effective_from).toLocaleString("id-ID")}</td><td className="p-4">{rule.is_active && !rule.effective_until ? "Aktif" : "Riwayat"}</td></tr>)}{!rules.length && <tr><td className="p-8 text-center text-gray-500" colSpan={5}>Belum ada aturan. Tarif belum ditentukan; checkout seller partner memerlukan konfigurasi komisi.</td></tr>}</tbody></table></div>
    <h2 className="mb-3 mt-7 text-lg font-bold">Tarif khusus seller</h2><div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">{sellers.map((seller) => <div key={seller.id} className="flex justify-between border-b p-4 text-sm last:border-0"><span>{seller.name}</span><span>{(seller as Target & { commission_rate_bps?: number | null }).commission_rate_bps == null ? "Mengikuti aturan kategori/global" : `${((seller as Target & { commission_rate_bps: number }).commission_rate_bps / 100).toLocaleString("id-ID")}% · seller override`}</span></div>)}{!sellers.length && <p className="p-5 text-sm text-gray-500">Belum ada seller partner.</p>}</div>
  </>;
}
