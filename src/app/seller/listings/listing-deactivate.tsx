"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ListingDeactivate({ listingId, title }: { listingId: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function deactivate() {
    if (!window.confirm(`Arsipkan “${title}”? Listing tidak akan tampil ke pembeli baru; pesanan yang sudah dibuat tetap diproses.`)) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/listings/${encodeURIComponent(listingId)}/deactivate`, { method: "POST" });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Listing gagal diarsipkan.");
      setMessage("Listing berhasil diarsipkan.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Listing gagal diarsipkan.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-3">
    <button type="button" onClick={() => void deactivate()} disabled={busy} className="rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold !text-white transition-colors hover:bg-[#008EFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF] disabled:cursor-not-allowed disabled:bg-brand-primary disabled:text-white disabled:opacity-100">
      {busy ? "Menyimpan…" : "Arsipkan listing"}
    </button>
    {message ? <p role="status" aria-live="polite" className="text-xs text-gray-600">{message}</p> : null}
  </div>;
}

