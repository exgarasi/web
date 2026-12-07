"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ADMIN_BULK_APPROVAL_LIMIT, filterModerationQueue, getListingApprovalIssues, type ModerationQueueFilter } from "@/lib/admin-moderation-queue";
import Image from "next/image";

type Listing = {
  id: string;
  title: string;
  sku: string;
  storeName: string;
  storeStatus: string;
  status: string;
  moderationStatus: string;
  stock: number;
  price: string;
  currency: string;
  condition: string;
  categoryId: string | null;
  categoryStatus: "active" | "inactive" | "non_buyer" | "unknown";
  hasPhoto: boolean;
  imageUrl: string | null;
};

type BulkResult = { id: string; title: string; state: "approved" | "failed" | "unknown"; message: string };

export function AdminListingModeration({ listings, canReadAudit, canReadFullDetails, canApproveListing, canBulkApprove }: { listings: Listing[]; canReadAudit: boolean; canReadFullDetails: boolean; canApproveListing: boolean; canBulkApprove: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ModerationQueueFilter>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selectedForBulk, setSelectedForBulk] = useState<Record<string, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkResult[]>([]);

  function approvalIssues(item: Listing) {
    return getListingApprovalIssues({
      title: item.title,
      sku: item.sku,
      storeStatus: item.storeStatus,
      price: item.price,
      currency: item.currency,
      condition: item.condition,
      stock: item.stock,
      categoryId: item.categoryId,
      categoryStatus: item.categoryStatus,
      imageKey: item.hasPhoto ? "present" : null,
    });
  }

  function isPending(item: Listing) {
    return ["pending", "pending_review"].includes(item.moderationStatus)
      && ["draft", "pending_review"].includes(item.status);
  }

  const visibleListings = filterModerationQueue(listings, filter, query);
  const eligibleForBulk = visibleListings.filter(item => isPending(item) && approvalIssues(item).length === 0);
  const selectedItems = eligibleForBulk.filter(item => selectedForBulk[item.id]);
  const selectedCount = selectedItems.length;

  function selectEligibleListings() {
    setBulkResults([]);
    setSelectedForBulk(Object.fromEntries(eligibleForBulk.slice(0, ADMIN_BULK_APPROVAL_LIMIT).map(item => [item.id, true])));
  }

  async function approveSelected() {
    const selected = selectedItems.slice(0, ADMIN_BULK_APPROVAL_LIMIT);
    if (!canBulkApprove || !selected.length || bulkBusy) return;
    const confirmed = window.confirm(`Setujui ${selected.length} listing yang lolos pemeriksaan? Tiap listing diproses terpisah; hasil dapat sebagian berhasil.`);
    if (!confirmed) return;

    setBulkBusy(true);
    setBulkResults([]);
    setSelectedForBulk({});
    const results: BulkResult[] = [];
    for (const item of selected) {
      try {
        const response = await fetch(`/api/admin/catalog/${item.id}/moderation`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision: "approved", note: "" }),
        });
        const payload = await response.json().catch(() => null) as { error?: unknown; moderation?: { listing_id?: unknown; decision?: unknown } } | null;
        results.push(!response.ok
          ? { id: item.id, title: item.title, state: "failed", message: typeof payload?.error === "string" ? payload.error : `Gagal (${response.status}).` }
          : payload?.moderation?.listing_id === item.id && payload.moderation.decision === "approved"
            ? { id: item.id, title: item.title, state: "approved", message: "Disetujui dan dicatat dalam audit." }
            : { id: item.id, title: item.title, state: "unknown", message: "Respons server tidak dapat dipastikan; segarkan antrean sebelum mencoba lagi." });
      } catch {
        results.push({ id: item.id, title: item.title, state: "unknown", message: "Hasil belum diketahui; segarkan antrean sebelum mencoba lagi." });
      }
    }
    setBulkResults(results);
    setBulkBusy(false);
    router.refresh();
  }

  async function review(item: Listing, decision: "approved" | "rejected") {
    if (decision === "approved" && !canApproveListing) {
      setErrors(current => ({ ...current, [item.id]: "Akun ini tidak memiliki izin untuk menyetujui listing." }));
      return;
    }
    if (decision === "approved" && canReadFullDetails) {
      const issues = approvalIssues(item);
      if (issues.length) {
        setErrors(current => ({ ...current, [item.id]: `Listing belum siap disetujui: ${issues.join(" ")}` }));
        return;
      }
    }
    const note = notes[item.id] ?? "";
    if (decision === "rejected" && note.trim().length < 3) {
      setErrors(current => ({ ...current, [item.id]: "Alasan penolakan minimal 3 karakter." }));
      return;
    }
    setBusy(item.id);
    setErrors(current => ({ ...current, [item.id]: "" }));
    setMessages(current => ({ ...current, [item.id]: "" }));
    try {
      const response = await fetch(`/api/admin/catalog/${item.id}/moderation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Moderasi listing gagal.");
      setMessages(current => ({ ...current, [item.id]: decision === "approved" ? "Listing disetujui dan diterbitkan." : "Listing ditolak." }));
      router.refresh();
    } catch (error) {
      setErrors(current => ({ ...current, [item.id]: error instanceof Error ? error.message : "Moderasi listing gagal." }));
    } finally {
      setBusy("");
    }
  }

  return <>
    <div className="flex flex-wrap items-end gap-3 border-b border-gray-100 p-4">
      <label className="grid min-w-56 flex-1 gap-1 text-xs font-semibold text-gray-600">Cari judul, SKU, atau toko
        <input type="search" value={query} onChange={event => { setQuery(event.target.value); setSelectedForBulk({}); setBulkResults([]); }} className="h-10 rounded-lg border border-gray-300 px-3 text-sm" placeholder="Contoh: Diecast atau SKU" />
      </label>
      <label className="grid gap-1 text-xs font-semibold text-gray-600">Status moderasi
        <select value={filter} onChange={event => { setFilter(event.target.value as ModerationQueueFilter); setSelectedForBulk({}); setBulkResults([]); }} className="h-10 rounded-lg border border-gray-300 px-3 text-sm">
          <option value="pending">Menunggu review</option><option value="approved">Disetujui</option><option value="rejected">Ditolak</option><option value="other">Status lain</option><option value="all">Semua status</option>
        </select>
      </label>
      <p className="text-xs text-gray-500">{visibleListings.length} dari {listings.length} record pada queue terbaru.</p>
    </div>
    {canBulkApprove ? <section aria-label="Persetujuan listing massal" className="grid gap-3 border-b border-gray-100 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-xs text-gray-700">{eligibleForBulk.length} listing lolos pemeriksaan pada hasil filter · maks. {ADMIN_BULK_APPROVAL_LIMIT} per batch · tiap item diproses terpisah. Batas batch ini hanya berlaku pada antarmuka.</p>
        <button type="button" onClick={selectEligibleListings} disabled={bulkBusy || eligibleForBulk.length === 0} className="rounded-lg border border-[#001424] bg-[#001424] px-3 py-2 text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Pilih hingga {ADMIN_BULK_APPROVAL_LIMIT} yang siap</button>
        <button type="button" onClick={() => void approveSelected()} disabled={bulkBusy || selectedCount === 0} className="rounded-lg border border-emerald-700 bg-[#001424] px-3 py-2 text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">{bulkBusy ? "Memproses…" : `Setujui ${selectedCount} terpilih`}</button>
        <button type="button" onClick={() => { setSelectedForBulk({}); setBulkResults([]); }} disabled={bulkBusy || selectedCount === 0} className="rounded-lg border border-[#001424] bg-[#001424] px-3 py-2 text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Batal pilih</button>
      </div>
      {bulkBusy ? <p role="status" className="text-xs text-blue-900">Memproses listing satu per satu. Jangan muat ulang halaman.</p> : null}
      {bulkResults.length ? <div role="status" aria-live="polite" className="grid gap-1 text-xs">
        <p className="font-semibold">Hasil batch: {bulkResults.filter(result => result.state === "approved").length} berhasil, {bulkResults.filter(result => result.state === "failed").length} gagal, {bulkResults.filter(result => result.state === "unknown").length} belum diketahui.</p>
        {bulkResults.map(result => <p key={result.id} className={result.state === "approved" ? "text-emerald-800" : result.state === "failed" ? "text-rose-800" : "text-amber-900"}>{result.title} · {result.id}: {result.message}</p>)}
      </div> : null}
    </section> : null}
    <div className="divide-y divide-gray-100">
    {visibleListings.map(item => {
      const pending = isPending(item);
      // The client completeness hint is only authoritative for Admin roles
      // that receive the category/details projection. Other moderation roles
      // retain review/rejection access while approval checks remain unavailable.
      const approvalIssuesForItem = pending && canReadFullDetails ? approvalIssues(item) : [];
      const approvalChecksUnavailable = pending && canApproveListing && !canReadFullDetails;
      return <article key={item.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs text-gray-400">{item.sku} · {item.storeName}</p>
          <p className="mt-1 text-xs text-gray-500">Moderasi: {item.moderationStatus} · Listing: {item.status} · Stok tersedia: {item.stock}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold">{new Intl.NumberFormat("id-ID", { style: "currency", currency: item.currency, maximumFractionDigits: 0 }).format(Number(item.price))}</span>
          {pending ? <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Alasan penolakan" value={notes[item.id] ?? ""} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} placeholder="Catatan jika ditolak" className="h-9 w-40 rounded-lg border px-2 text-xs" />
            {canBulkApprove ? <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={Boolean(selectedForBulk[item.id])} onChange={event => { setBulkResults([]); setSelectedForBulk(current => ({ ...current, [item.id]: event.target.checked })); }} disabled={bulkBusy || approvalIssuesForItem.length > 0 || (!selectedForBulk[item.id] && selectedCount >= ADMIN_BULK_APPROVAL_LIMIT)} aria-describedby={approvalIssuesForItem.length ? `approval-issues-${item.id}` : undefined} />Pilih</label> : null}
            <button type="button" onClick={() => void review(item, "approved")} disabled={!canApproveListing || bulkBusy || busy === item.id || approvalIssuesForItem.length > 0} aria-describedby={approvalIssuesForItem.length ? `approval-issues-${item.id}` : approvalChecksUnavailable ? `approval-checks-unavailable-${item.id}` : undefined} className="rounded-lg border border-emerald-400 bg-[#001424] px-3 py-2 font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Setujui</button>
            <button type="button" onClick={() => void review(item, "rejected")} disabled={!canApproveListing || bulkBusy || busy === item.id} className="rounded-lg border border-rose-400 bg-[#001424] px-3 py-2 font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Tolak</button>
            {approvalIssuesForItem.length ? <p id={`approval-issues-${item.id}`} role="note" className="basis-full text-xs text-amber-800">Belum dapat disetujui: {approvalIssuesForItem.join(" ")} Persetujuan dibuka setelah semua data dapat diverifikasi oleh server Admin.</p> : null}
      {approvalChecksUnavailable ? <p id={`approval-checks-unavailable-${item.id}`} role="note" className="basis-full text-xs text-amber-800">Kelengkapan diperiksa oleh server saat persetujuan. Detail lengkap listing hanya tersedia bagi Admin dan Super Admin.</p> : null}
          </div> : <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">{item.status}</span>}
          <button type="button" aria-expanded={Boolean(expanded[item.id])} aria-controls={`listing-detail-${item.id}`} onClick={() => setExpanded(current => ({ ...current, [item.id]: !current[item.id] }))} className="rounded-lg border border-[#001424] bg-[#001424] px-3 py-2 font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">{expanded[item.id] ? "Tutup detail" : "Lihat detail"}</button>
          {canReadFullDetails ? <Link href={`/admin/catalog/${item.id}`} className="font-semibold text-sky-700 hover:underline">Detail lengkap</Link> : null}
          {canReadAudit ? <Link href={`/admin/audit?domain=catalog&resourceId=${encodeURIComponent(item.id)}`} className="font-semibold text-sky-700 hover:underline">Riwayat audit</Link> : null}
          {item.moderationStatus === "approved" ? <span className="text-[11px] text-amber-800">Listing disetujui · suspend belum tersedia</span> : null}
        </div>
        {expanded[item.id] ? <section id={`listing-detail-${item.id}`} aria-label={`Detail ${item.title}`} className="grid gap-4 rounded-xl border border-sky-100 bg-sky-50/60 p-4 sm:col-span-2 sm:grid-cols-[9rem_1fr]">
          {item.imageUrl ? <Image src={item.imageUrl} alt={`Foto utama ${item.title}`} width={160} height={160} unoptimized className="aspect-square w-36 rounded-lg border border-gray-200 bg-white object-contain" /> : <div role="img" aria-label="Foto utama tidak tersedia" className="flex aspect-square w-36 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white px-3 text-center text-xs text-gray-500">Foto utama tidak tersedia</div>}
          <dl className="grid content-start gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-gray-500">Kondisi</dt><dd className="font-medium">{item.condition || "Tidak dicantumkan"}</dd></div>
            <div><dt className="text-xs text-gray-500">Harga</dt><dd className="font-medium">{new Intl.NumberFormat("id-ID", { style: "currency", currency: item.currency, maximumFractionDigits: 0 }).format(Number(item.price))}</dd></div>
            <div><dt className="text-xs text-gray-500">Stok tersedia</dt><dd className="font-medium">{item.stock}</dd></div>
            <div><dt className="text-xs text-gray-500">ID listing</dt><dd className="break-all font-mono text-xs">{item.id}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs text-gray-500">Status</dt><dd className="font-medium">{item.status} · {item.moderationStatus}</dd></div>
            <p className="text-xs text-gray-600 sm:col-span-2">Buka detail lengkap untuk meninjau deskripsi, atribut tersimpan, dan seluruh foto listing.</p>
          </dl>
        </section> : null}
        {errors[item.id] ? <p role="alert" className="text-xs text-rose-700 sm:col-span-2">{errors[item.id]}</p> : null}
        {messages[item.id] ? <p role="status" className="text-xs text-emerald-700 sm:col-span-2">{messages[item.id]}</p> : null}
      </article>;
    })}
    {!visibleListings.length ? <p className="px-5 py-10 text-center text-sm text-gray-500">Tidak ada listing yang cocok dengan filter ini.</p> : null}
    </div>
  </>;
}
