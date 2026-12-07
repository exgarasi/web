"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { isSellerBulkImportOutcomeUnknown, sellerBulkCsvGoogleDriveFileId, sellerBulkCsvSelectionError } from "@/lib/seller-bulk-csv-import";

type PreviewRow = {
  rowNumber: number;
  data: Record<string, string>;
  issues: Array<{ field: string; message: string }>;
};
type PreviewResult = {
  summary: { total: number; valid: number; invalid: number };
  rows: PreviewRow[];
  warnings?: string[];
  note: string;
};
type ImportResult = { total: number; created: number; skipped: number; issues: Array<{ rowNumber?: number; field?: string; message: string }>; message: string; listings: Array<{ rowNumber: number; listingId: string }> };

function isImportResult(value: unknown): value is ImportResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<ImportResult>;
  return Number.isInteger(result.total) && Number.isInteger(result.created) && Number.isInteger(result.skipped)
    && typeof result.message === "string" && Array.isArray(result.listings)
    && Array.isArray(result.issues)
    && result.listings.every((listing) => listing && Number.isInteger(listing.rowNumber) && typeof listing.listingId === "string");
}

function apiErrorMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") return fallback;
  const data = payload as { error?: unknown; issues?: unknown; rowNumber?: unknown };
  const message = typeof data.error === "string" ? data.error : fallback;
  const issues = Array.isArray(data.issues) ? data.issues.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const issue = raw as { rowNumber?: unknown; field?: unknown; message?: unknown };
    if (typeof issue.message !== "string") return [];
    const row = typeof issue.rowNumber === "number" ? `Baris ${issue.rowNumber}` : "Foto";
    const field = typeof issue.field === "string" ? ` · ${issue.field}` : "";
    return [`${row}${field}: ${issue.message}`];
  }) : [];
  if (!issues.length && typeof data.rowNumber === "number") return `${message} (baris ${data.rowNumber})`;
  return issues.length ? `${message}\n${issues.join("\n")}` : message;
}

function imagePreviewLabel(value: string) {
  const driveId = sellerBulkCsvGoogleDriveFileId(value);
  if (driveId) return `Google Drive · ${driveId.slice(0, 10)}…`;
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return `${url.hostname} · ${url.pathname.split("/").filter(Boolean).at(-1) || "foto"}`;
  } catch { /* Display filenames and invalid entries as provided. */ }
  return value;
}

export function SellerBulkCsv({ stores, categories }: { stores: Array<{ id: string; name: string; status: string }>; categories: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const activeStores = stores.filter((store) => store.status === "active");
  const [storeId, setStoreId] = useState(activeStores[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importOutcomeUnknown, setImportOutcomeUnknown] = useState(false);
  const [error, setError] = useState("");

  function downloadCategories() {
    const cell = (value: string) => /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    const csv = ["category_id,category", ...categories.map((category) => [category.id, category.name].map(cell).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "exgarasi-active-categories.csv";
      link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function validate() {
    if (!file || !storeId || importOutcomeUnknown) return;
    setBusy(true); setError(""); setPreview(null); setImportResult(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("storeId", storeId);
      imageFiles.forEach((image) => body.append("images", image, image.name));
      const response = await fetch("/api/seller/products/bulk/preview", { method: "POST", body, signal: AbortSignal.timeout(30_000) });
      const data = await response.json();
      if (!response.ok) throw new Error(apiErrorMessage(data, "Validasi CSV gagal."));
      setPreview(data as PreviewResult);
    } catch (cause) {
      setError(cause instanceof Error && cause.name === "TimeoutError"
        ? "Validasi belum mendapat respons dalam 30 detik. Periksa koneksi lalu coba lagi."
        : cause instanceof TypeError
          ? "Tidak dapat terhubung untuk memvalidasi CSV. Periksa koneksi lalu coba lagi."
          : cause instanceof Error ? cause.message : "Validasi CSV gagal.");
    } finally { setBusy(false); }
  }

  async function importCsv() {
    if (!file || !storeId || !preview || preview.summary.valid === 0 || importResult || importOutcomeUnknown) return;
    const confirmed = window.confirm(
      `Simpan ${preview.summary.valid} produk valid sebagai Draft? ${preview.summary.invalid} baris bermasalah akan dilewati. Jika pemeriksaan katalog atau transaksi gagal saat penyimpanan, seluruh kelompok valid ini dibatalkan.`,
    );
    if (!confirmed) return;

    setImporting(true); setError("");
    let requestStarted = false;
    let responseParsed = false;
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("storeId", storeId);
      imageFiles.forEach((image) => body.append("images", image, image.name));
      requestStarted = true;
      const response = await fetch("/api/seller/products/bulk/import", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        responseParsed = true;
        if (isSellerBulkImportOutcomeUnknown({
          requestStarted,
          responseParsed,
          serverReportedUnknown: Boolean(data && typeof data === "object" && "outcomeUnknown" in data && data.outcomeUnknown === true),
        })) setImportOutcomeUnknown(true);
        throw new Error(apiErrorMessage(data, "Impor CSV gagal."));
      }
      if (!isImportResult(data)) throw new Error("Respons impor tidak lengkap.");
      responseParsed = true;
      setImportResult(data as ImportResult);
      router.refresh();
    } catch (cause) {
      if (isSellerBulkImportOutcomeUnknown({ requestStarted, responseParsed })) {
        setImportOutcomeUnknown(true);
        setError("Respons impor tidak diterima dengan lengkap. Hasilnya belum dapat dipastikan; periksa daftar produk dan segarkan halaman sebelum mencoba lagi.");
      } else {
      setError(cause instanceof Error ? cause.message : "Impor CSV gagal.");
      }
    } finally { setImporting(false); }
  }

  return <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">Katalog produk</p>
        <h2 className="mt-2 text-xl font-bold">CSV Produk — Impor & Ekspor</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-500">Validasi dan tambah produk baru secara massal. Ekspor katalog tersedia sebagai referensi.</p>
      </div>
      <div className="flex flex-wrap gap-2"><a href="/templates/exgarasi-products-template.csv" download className="rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00314d]">Unduh template CSV</a><button type="button" onClick={downloadCategories} disabled={categories.length===0} className="rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00314d] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">Unduh ID kategori aktif</button>{activeStores.length > 0 && <a href={`/api/seller/products/bulk/export?storeId=${storeId}`} className="rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00314d]">Ekspor produk toko</a>}</div>
    </div>
    {activeStores.length === 0 ? <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Impor produk akan tersedia setelah toko disetujui dan berstatus aktif.</p> : <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-600">Toko tujuan
          <select value={storeId} disabled={importOutcomeUnknown} onChange={(e) => { setStoreId(e.target.value); setPreview(null); setImportResult(null); setError(""); }} className="mt-2 h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm">
            {activeStores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-gray-600">File CSV
          <input type="file" accept=".csv,text/csv" disabled={importOutcomeUnknown} onChange={(e) => {
            const selected = e.currentTarget.files?.[0] ?? null;
            setPreview(null); setImportResult(null);
            const issue = selected ? sellerBulkCsvSelectionError(selected, "csv") : null;
            if (issue) { setFile(null); setError(issue); e.currentTarget.value = ""; return; }
            setFile(selected); setError("");
          }} className="mt-2 block w-full rounded-xl border border-gray-200 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2" />
          <span id="bulk-csv-file-hint" className="mt-1 block font-normal text-gray-500">Pilih file .csv di sini. Foto produk dipilih terpisah pada kolom di bawah.</span>
        </label>
        <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Foto produk (opsional)
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple disabled={importOutcomeUnknown} onChange={(e) => {
            const selected = Array.from(e.currentTarget.files ?? []);
            setPreview(null); setImportResult(null);
            const issue = selected.map((image) => sellerBulkCsvSelectionError(image, "image")).find(Boolean);
            if (issue) { setImageFiles([]); setError(issue); e.currentTarget.value = ""; return; }
            setImageFiles(selected); setError("");
          }} className="mt-2 block w-full rounded-xl border border-gray-200 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2" />
          <span className="mt-1 block font-normal text-gray-500">Pilih foto lokal di sini, atau isi kolom image_1–image_5 pada CSV dengan nama file atau tautan unduh Google Drive publik. Satu foto hanya untuk satu produk. Maksimal 100 foto lokal atau 10 tautan Drive, 8 MB per foto, 20 MB total; JPG, PNG, atau WebP. Pengunduhan Drive dibatasi 60 detik per impor. File Drive harus dapat diakses siapa saja dengan link.</span>
          {imageFiles.length > 0 && <span aria-live="polite" className="mt-2 block break-words font-normal text-gray-700">{imageFiles.length} foto dipilih: {imageFiles.slice(0, 8).map((image) => image.name).join(", ")}{imageFiles.length > 8 ? `, dan ${imageFiles.length - 8} lainnya` : ""}</span>}
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={validate} disabled={!file || !storeId || busy || importOutcomeUnknown} aria-describedby={!file ? "bulk-csv-file-hint" : undefined} className={`rounded-xl bg-brand-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#00314d] ${busy ? "cursor-wait" : "disabled:cursor-not-allowed"} disabled:bg-brand-primary disabled:text-white disabled:opacity-100`}>{busy ? "Memeriksa CSV…" : "Validasi & Preview"}</button>
        {!file && <span className="text-xs text-gray-500">Pilih CSV terlebih dahulu untuk mengaktifkan validasi.</span>}
        <span className="text-xs text-gray-500">Maksimal CSV 2 MB · 100 produk · foto harus dipetakan dengan nama file · category_id harus cocok dengan daftar kategori aktif</span>
      </div>
    </>}
    {error && <p role="alert" className="mt-4 whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {importOutcomeUnknown && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Hasil impor belum dapat dipastikan. Jangan kirim ulang dulu. <a className="font-semibold underline" href="/seller/listings">Periksa daftar produk toko</a>, lalu segarkan halaman penuh sebelum mencoba impor lagi.</p>}
    {preview && <>
      <div className="mt-6 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-gray-50 p-3"><p className="text-xs text-gray-500">Total baris</p><p className="mt-1 text-2xl font-black">{preview.summary.total}</p></div>
        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Valid</p><p className="mt-1 text-2xl font-black text-emerald-800">{preview.summary.valid}</p></div>
        <div className="rounded-xl bg-red-50 p-3"><p className="text-xs text-red-700">Perlu diperbaiki</p><p className="mt-1 text-2xl font-black text-red-800">{preview.summary.invalid}</p></div>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="p-3">Baris</th><th className="p-3">Produk</th><th className="p-3">SKU</th><th className="p-3">Harga</th><th className="p-3">Foto</th><th className="p-3">Hasil validasi</th></tr></thead>
          <tbody>{preview.rows.map((row) => <tr key={row.rowNumber} className="border-t border-gray-100 align-top">
            <td className="p-3">{row.rowNumber}</td><td className="p-3 font-semibold">{row.data.title || "—"}<p className="mt-1 text-xs font-normal text-gray-500">{row.data.category || "Kategori belum diisi"}</p></td>
            <td className="p-3">{row.data.sku || "—"}</td><td className="p-3">{row.data.currency || "IDR"} {row.data.price || "—"}</td>
          <td className="p-3">{(() => {
            const names = [1, 2, 3, 4, 5].map((n) => row.data[`image_${n}`]).filter(Boolean);
            return <>{names.length}/5 terisi{names.length > 0 && <ul className="mt-1 max-w-48 space-y-1 text-xs text-gray-500">{names.map((name, index) => <li key={`${name}-${index}`} className="break-all">{imagePreviewLabel(name)}</li>)}</ul>}</>;
          })()}</td>
            <td className="p-3">{row.issues.length ? <ul className="space-y-1 text-xs text-red-700">{row.issues.map((issue, i) => <li key={i}><strong>{issue.field}:</strong> {issue.message}</li>)}</ul> : <span className="font-semibold text-emerald-700">Valid</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {preview.warnings?.map((warning, index) => <p key={index} className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{warning}</p>)}
      <p className="mt-4 rounded-xl bg-gray-50 p-4 text-sm text-gray-600">CSV hanya membuat produk baru. Impor menyimpan baris valid sebagai Draft; baris yang bermasalah dilewati dan tidak membuat produk. Perbaiki alasan yang ditampilkan, lalu validasi ulang. Untuk mengedit listing yang sudah ada, gunakan halaman produk.</p>
      {preview.summary.total > 0 && preview.summary.valid > 0 && !importResult && <button type="button" onClick={importCsv} disabled={importing || busy || importOutcomeUnknown} className="mt-4 rounded-xl bg-brand-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#00314d] disabled:cursor-wait disabled:bg-brand-primary disabled:text-white disabled:opacity-100">{importing ? "Mengimpor produk…" : `Simpan ${preview.summary.valid} produk valid sebagai Draft`}</button>}
    </>}
    {importResult && <div role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
      <p>Berhasil menyimpan {importResult.created} dari {importResult.total} produk sebagai Draft. {importResult.skipped} baris bermasalah tidak disimpan. Foto produk valid yang dipetakan ikut diunggah. {importResult.message}</p>
      {importResult.issues.length > 0 && <div className="mt-3 rounded-lg bg-white/70 p-3"><p className="font-semibold">Perbaiki baris berikut, lalu validasi ulang:</p><ul className="mt-2 space-y-1">{importResult.issues.map((issue, index) => <li key={`${issue.rowNumber ?? "csv"}-${issue.field ?? "field"}-${index}`}>{issue.rowNumber ? `Baris ${issue.rowNumber}` : "CSV"}{issue.field ? ` · ${issue.field}` : ""}: {issue.message}</li>)}</ul></div>}
      <details className="mt-3">
        <summary className="cursor-pointer font-semibold">Lihat listing hasil impor untuk melengkapi detail</summary>
        <ul className="mt-2 space-y-1">
          {importResult.listings.map((listing) => {
            const row = preview?.rows.find((item) => item.rowNumber === listing.rowNumber);
            return <li key={listing.listingId}>Baris {listing.rowNumber}: <a className="font-semibold underline" href={`/seller/listings/${encodeURIComponent(listing.listingId)}/edit`}>{row?.data.title || "Edit listing & unggah foto"}</a></li>;
          })}
        </ul>
      </details>
    </div>}
      {preview && <p className="mt-3 rounded-xl bg-sky-50 p-4 text-sm text-sky-800">Impor membuat produk sebagai Draft agar Seller dapat melengkapi data sebelum moderasi Admin. Foto lokal dan foto dari tautan Google Drive publik akan diunggah ke Media EXGARASI lalu dipetakan sesuai kolom image_1–image_5. URL Media EXGARASI milik toko ini juga dapat digunakan. Tautan Drive privat, file non-gambar, dan URL eksternal lain tidak didukung.</p>}
  </section>;
}

