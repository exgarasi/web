"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { classifyInventoryAdjustmentOutcome } from "@/lib/inventory-adjustment";

type InventoryRow = {
  listingId: string;
  title: string;
  sku: string;
  storeName: string;
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
};

export function SellerInventoryAdjustments({ rows }: { rows: InventoryRow[] }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, { delta: string; note: string }>>({});
  const [busyId, setBusyId] = useState("");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [outcomeUnknown, setOutcomeUnknown] = useState<Record<string, boolean>>({});

  function update(listingId: string, field: "delta" | "note", value: string) {
    setDrafts((current) => ({
      ...current,
      [listingId]: {
        delta: current[listingId]?.delta ?? "",
        note: current[listingId]?.note ?? "",
        [field]: value,
      },
    }));
  }

  async function adjust(listingId: string) {
    if (outcomeUnknown[listingId]) return;
    const draft = drafts[listingId];
    const quantityDelta = Number(draft?.delta);
    const note = draft?.note?.trim() ?? "";
    if (!Number.isSafeInteger(quantityDelta) || quantityDelta === 0 || Math.abs(quantityDelta) > 100000 || note.length < 3 || note.length > 500) {
      setErrors((current) => ({ ...current, [listingId]: "Masukkan perubahan stok bulat (bukan 0, maksimal ±100.000) dan catatan 3–500 karakter." }));
      return;
    }

    setBusyId(listingId);
    setErrors((current) => ({ ...current, [listingId]: "" }));
    setMessages((current) => ({ ...current, [listingId]: "" }));
    try {
      let response: Response;
      try {
        response = await fetch("/api/seller/inventory/adjust", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listingId, quantityDelta, note }),
        });
      } catch {
        setOutcomeUnknown((current) => ({ ...current, [listingId]: true }));
        setErrors((current) => ({ ...current, [listingId]: "Hasil penyesuaian belum terkonfirmasi. Muat ulang dashboard dan periksa stok terbaru sebelum membuat penyesuaian berikutnya." }));
        return;
      }

      let data: { inventory?: unknown; error?: unknown };
      try {
        data = await response.json() as { inventory?: unknown; error?: unknown };
      } catch {
        setOutcomeUnknown((current) => ({ ...current, [listingId]: true }));
        setErrors((current) => ({ ...current, [listingId]: "Respons penyesuaian tidak terbaca; hasilnya belum terkonfirmasi. Muat ulang dashboard dan periksa stok terbaru sebelum membuat penyesuaian berikutnya." }));
        return;
      }

      const outcome = classifyInventoryAdjustmentOutcome({
        status: response.status,
        bodyParsed: true,
        ok: response.ok,
        inventory: data.inventory,
        error: data.error,
      });
      if (outcome.kind === "unknown") {
        setOutcomeUnknown((current) => ({ ...current, [listingId]: true }));
        setErrors((current) => ({ ...current, [listingId]: "Hasil penyesuaian belum terkonfirmasi. Muat ulang dashboard dan periksa stok terbaru sebelum membuat penyesuaian berikutnya." }));
        return;
      }
      if (outcome.kind === "failure") throw new Error(outcome.message);

      const inventory = outcome.inventory;
      setMessages((current) => ({
        ...current,
        [listingId]: `Stok diperbarui. Fisik: ${inventory.physicalStock}, dipesan: ${inventory.reservedStock}, tersedia: ${inventory.availableStock}.`,
      }));
      setDrafts((current) => ({ ...current, [listingId]: { delta: "", note: "" } }));
      router.refresh();
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [listingId]: error instanceof Error ? error.message : "Penyesuaian stok gagal.",
      }));
    } finally {
      setBusyId("");
    }
  }

  if (rows.length === 0) return null;

  return <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
    <div>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">Operasional toko</p>
      <h2 className="mt-2 text-xl font-bold">Penyesuaian stok</h2>
      <p className="mt-1 text-sm text-gray-500">Setiap perubahan dicatat sebagai pergerakan stok. Stok fisik tidak dapat diturunkan di bawah jumlah yang sudah dipesan.</p>
    </div>
    <div className="mt-5 space-y-4">
      {rows.map((row) => {
        const draft = drafts[row.listingId] ?? { delta: "", note: "" };
        return <div key={row.listingId} className="rounded-xl border border-gray-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{row.title}</p>
              <p className="mt-1 text-xs text-gray-500">{row.storeName} · SKU {row.sku}</p>
            </div>
            <div className="flex gap-4 text-right text-xs">
              <div><p className="text-gray-500">Fisik</p><p className="mt-1 text-lg font-bold">{row.physicalStock}</p></div>
              <div><p className="text-gray-500">Dipesan</p><p className="mt-1 text-lg font-bold">{row.reservedStock}</p></div>
              <div><p className="text-gray-500">Tersedia</p><p className="mt-1 text-lg font-bold">{row.availableStock}</p></div>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr_auto]">
            <label className="text-xs font-semibold text-gray-600">Perubahan (+/-)
              <input type="number" step="1" value={draft.delta} disabled={busyId === row.listingId || outcomeUnknown[row.listingId]} onChange={(event) => update(row.listingId, "delta", event.target.value)} placeholder="Contoh: 5 atau -2" className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm disabled:bg-gray-100" />
            </label>
            <label className="text-xs font-semibold text-gray-600">Catatan
              <input value={draft.note} disabled={busyId === row.listingId || outcomeUnknown[row.listingId]} onChange={(event) => update(row.listingId, "note", event.target.value)} maxLength={500} placeholder="Contoh: stok masuk dari pemasok" className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm disabled:bg-gray-100" />
            </label>
            <button type="button" onClick={() => adjust(row.listingId)} disabled={busyId === row.listingId || outcomeUnknown[row.listingId]} className="self-end rounded-lg bg-brand-primary px-4 py-2.5 text-xs font-bold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">
              {busyId === row.listingId ? "Menyimpan…" : "Simpan stok"}
            </button>
          </div>
          {outcomeUnknown[row.listingId] && <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Muat ulang &amp; periksa stok</button>}
          {errors[row.listingId] && <p role="alert" className="mt-3 text-xs text-red-700">{errors[row.listingId]}</p>}
          {messages[row.listingId] && <p role="status" className="mt-3 text-xs text-emerald-700">{messages[row.listingId]}</p>}
        </div>;
      })}
    </div>
    <p className="mt-4 text-xs text-gray-500">Menampilkan maksimal 30 listing terbaru yang dapat dikelola oleh akun ini.</p>
  </section>;
}
