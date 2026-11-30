"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body>
        <main className="flex min-h-screen items-center justify-center bg-[#111318] px-5 py-16 text-white">
          <section className="w-full max-w-lg text-center">
            <p className="text-xs font-bold tracking-[.2em] text-sky-400">EXGARASI</p>
            <h1 className="mt-4 text-2xl font-black">Layanan sedang mengalami kendala</h1>
            <p className="mt-3 text-sm leading-6 text-gray-300">Halaman tidak dapat dimuat saat ini. Silakan coba lagi beberapa saat kemudian.</p>
            <button onClick={() => reset()} className="mt-7 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#111318]">Coba lagi</button>
          </section>
        </main>
      </body>
    </html>
  );
}
