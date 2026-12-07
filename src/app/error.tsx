"use client";

import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app] route rendering failed", { digest: error.digest });
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#f7f9fc] px-5 py-16 text-[#111318]">
      <section className="w-full max-w-lg rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-bold tracking-[.2em] text-sky-600">EXGARASI</p>
        <h1 className="mt-4 text-2xl font-black">Halaman belum dapat dimuat</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">Terjadi kendala sementara saat memuat data. Sesi akun Anda tidak otomatis dihapus. Silakan coba muat ulang halaman.</p>
        <button onClick={() => reset()} className="mt-7 rounded-xl bg-[#001424] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff]">Coba lagi</button>
      </section>
    </main>
  );
}
