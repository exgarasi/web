"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { filterModerationQueue, type ModerationQueueFilter } from "@/lib/admin-moderation-queue";
import Image from "next/image";

type Listing = {
  id: string;
  title: string;
  sku: string;
  storeName: string;
  status: string;
  moderationStatus: string;
  stock: number;
  price: string;
  currency: string;
  condition: string;
  imageUrl: string | null;
};

export function AdminListingModeration({ listings, canReadAudit, canReadFullDetails }: { listings: Listing[]; canReadAudit: boolean; canReadFullDetails: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ModerationQueueFilter>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function review(item: Listing, decision: "approved" | "rejected") {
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

  const visibleListings = filterModerationQueue(listings, filter, query);

  return <>
    <div className="flex flex-wrap items-end gap-3 border-b border-gray-100 p-4">
      <label className="grid min-w-56 flex-1 gap-1 text-xs font-semibold text-gray-600">Cari judul, SKU, atau toko
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} className="h-10 rounded-lg border border-gray-300 px-3 text-sm" placeholder="Contoh: Diecast atau SKU" />
      </label>
      <label className="grid gap-1 text-xs font-semibold text-gray-600">Status moderasi
        <select value={filter} onChange={event => setFilter(event.target.value as ModerationQueueFilter)} className="h-10 rounded-lg border border-gray-300 px-3 text-sm">
          <option value="pending">Menunggu review</option><option value="approved">Disetujui</option><option value="rejected">Ditolak</option><option value="other">Status lain</option><option value="all">Semua status</option>
        </select>
      </label>
      <p className="text-xs text-gray-500">{visibleListings.length} dari {listings.length} record pada queue terbaru.</p>
    </div>
    <div className="divide-y divide-gray-100">
    {visibleListings.map(item => {
      const pending = ["pending", "pending_review"].includes(item.moderationStatus)
        && ["draft", "pending_review"].includes(item.status);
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
            <button type="button" onClick={() => void review(item, "approved")} disabled={busy === item.id} className="rounded-lg border border-emerald-400 bg-[#001424] px-3 py-2 font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Setujui</button>
            <button type="button" onClick={() => void review(item, "rejected")} disabled={busy === item.id} className="rounded-lg border border-rose-400 bg-[#001424] px-3 py-2 font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:opacity-60">Tolak</button>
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
