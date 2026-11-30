"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
};

export function AdminListingModeration({ listings }: { listings: Listing[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});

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

  return <div className="divide-y divide-gray-100">
    {listings.map(item => {
      const pending = ["pending", "pending_review"].includes(item.moderationStatus)
        && ["draft", "pending_review"].includes(item.status);
      return <article key={item.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs text-gray-400">{item.sku} · {item.storeName}</p>
          <p className="mt-1 text-xs text-gray-500">Moderasi: {item.moderationStatus} · Listing: {item.status} · Stok: {item.stock}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold">{new Intl.NumberFormat("id-ID", { style: "currency", currency: item.currency, maximumFractionDigits: 0 }).format(Number(item.price))}</span>
          {pending ? <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Alasan penolakan" value={notes[item.id] ?? ""} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} placeholder="Catatan jika ditolak" className="h-9 w-40 rounded-lg border px-2 text-xs" />
            <button type="button" onClick={() => void review(item, "approved")} disabled={busy === item.id} className="rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white disabled:opacity-50">Setujui</button>
            <button type="button" onClick={() => void review(item, "rejected")} disabled={busy === item.id} className="rounded-lg bg-rose-600 px-3 py-2 font-bold text-white disabled:opacity-50">Tolak</button>
          </div> : <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">{item.status}</span>}
          <a href={`/catalog/${item.id}`} className="font-semibold text-sky-600 hover:underline">Lihat</a>
        </div>
        {errors[item.id] ? <p role="alert" className="text-xs text-rose-700 sm:col-span-2">{errors[item.id]}</p> : null}
        {messages[item.id] ? <p role="status" className="text-xs text-emerald-700 sm:col-span-2">{messages[item.id]}</p> : null}
      </article>;
    })}
  </div>;
}
