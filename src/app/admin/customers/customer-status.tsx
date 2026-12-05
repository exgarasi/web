"use client";
import { useState } from "react";

export function CustomerStatus({ id, status, disabled }: { id: string; status: string; disabled: boolean }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function update() {
    const nextStatus = status === "suspended" ? "active" : "suspended";
    setBusy(true); setError("");
    try { const response = await fetch("/api/admin/customers", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: id, status: nextStatus }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); location.reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Gagal memperbarui status."); }
    finally { setBusy(false); }
  }
  return <div className="text-right"><button disabled={disabled || busy} onClick={update} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40">{busy ? "Menyimpan…" : status === "suspended" ? "Aktifkan" : "Tangguhkan"}</button>{error && <p role="alert" className="mt-1 max-w-48 text-xs text-red-700">{error}</p>}</div>;
}
