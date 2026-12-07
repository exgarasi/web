"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { LanguageSwitcher, useLocale } from "@/components/locale-provider";
import { signIn } from "@/lib/auth-client";
import { BrandLogo } from "@/components/brand-logo";
import { resolveSignInCallbackURL } from "@/lib/sign-in-callback";
import { getSignInErrorMessage } from "@/lib/sign-in-error-message";

function getSignInCallbackURL() {
  if (typeof window === "undefined") return "/account/dashboard";
  return resolveSignInCallbackURL(
    new URLSearchParams(window.location.search).get("callbackURL"),
    window.location.origin,
    window.location.hostname,
  );
}

export default function SignInPage() {
  const router = useRouter();
  const { locale } = useLocale();
  const id = locale === "id";
  const errorLocale = id ? "id" : "en";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function signInWithGoogle() {
    setGoogleBusy(true);
    setError("");
    try {
      const result = await signIn.social({ provider: "google", callbackURL: getSignInCallbackURL() });
      if (result.error) setError(getSignInErrorMessage(result.error.code, errorLocale));
    } catch {
      setError(getSignInErrorMessage(null, errorLocale));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const callbackURL = getSignInCallbackURL();
      const result = await signIn.email({ email, password, callbackURL });
      if (result.error) setError(getSignInErrorMessage(result.error.code, errorLocale));
      else router.push(callbackURL);
    } catch {
      setError(getSignInErrorMessage(null, errorLocale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[1fr_.92fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-[#0c131c] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="absolute inset-0 bg-cover bg-center opacity-45" style={{backgroundImage:"url('https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1800&q=85')"}}/>
        <div className="absolute inset-0 bg-gradient-to-br from-[#09111b]/95 via-[#0b1520]/75 to-[#0b1520]/35"/>
        <Link href="https://exgarasi.id" aria-label="EXGARASI" className="relative z-10"><BrandLogo variant="dark" className="w-[170px]" /></Link>
        <div className="relative z-10 max-w-xl pb-8"><p className="text-[10px] font-bold tracking-[.25em] text-[#61bdff]">PASAR OTOMOTIF</p><h2 className="mt-5 text-5xl font-semibold leading-[1.04] tracking-[-.05em] xl:text-6xl">Satukan passion otomotif.</h2><p className="mt-6 max-w-md text-sm leading-7 text-white/65">{id ? "Masuk untuk mengelola koleksi, mengikuti pesanan, dan terhubung dengan ekosistem otomotif EXGARASI." : "Sign in to manage your collection, follow orders, and connect with the EXGARASI automotive ecosystem."}</p><div className="mt-10 flex items-center gap-2 text-[11px] text-white/60"><ShieldCheck size={15} className="text-[#55baff]"/> {id ? "Akses akun yang aman dan terverifikasi" : "Secure and verified account access"}</div></div>
        <p className="relative z-10 text-[10px] tracking-wider text-white/35">© {new Date().getFullYear()} EXGARASI</p>
      </section>
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between"><Link href="https://exgarasi.id" aria-label="Kembali ke EXGARASI" className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#001424] lg:hidden"><ArrowLeft size={14}/><BrandLogo className="w-[116px]" /></Link><div className="ml-auto flex items-center gap-2"><LanguageSwitcher/></div></div>
        <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col justify-center py-12">
          <Link href="https://exgarasi.id" className="hidden text-[11px] font-semibold text-[#8a94a3] transition hover:text-[#0099ff] lg:inline-flex"><ArrowLeft size={14} className="mr-2"/> {id ? "Kembali ke beranda" : "Back to home"}</Link>
          <p className="mt-8 text-[10px] font-bold tracking-[.25em] text-[#0099ff]">SELAMAT DATANG KEMBALI</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-.05em] text-[#111318]">{id ? "Selamat datang." : "Welcome back."}</h1>
          <p className="mt-3 text-[13px] leading-6 text-[#7b8794]">{id ? "Masuk ke akun EXGARASI Anda untuk melanjutkan." : "Sign in to your EXGARASI account to continue."}</p>
          <button type="button" onClick={signInWithGoogle} disabled={googleBusy || busy} className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#001424] text-[12px] font-bold text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white"><span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#e5e7eb] text-[13px] font-black text-[#4285F4]">G</span>{googleBusy ? (id ? "Menghubungkan ke Google..." : "Connecting to Google...") : (id ? "Lanjutkan dengan Google" : "Continue with Google")}</button>
          <div className="mt-6 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.16em] text-[#a0a9b5]"><span className="h-px flex-1 bg-[#e8edf2]"/>{id ? "atau dengan email" : "or continue with email"}<span className="h-px flex-1 bg-[#e8edf2]"/></div>
          <form onSubmit={submit} className="mt-6 space-y-5">
            <label className="block text-[11px] font-bold text-[#333b48]">{id ? "Alamat email" : "Email address"}<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com" className="mt-2.5 h-12 w-full rounded-xl border border-[#dfe5eb] bg-[#fbfcfd] px-4 text-[13px] font-normal outline-none transition placeholder:text-[#a5aeba] focus:border-[#0099ff] focus:bg-white focus:ring-4 focus:ring-[#0099ff]/10"/></label>
            <div>
              <label className="block text-[11px] font-bold text-[#333b48]">{id ? "Kata sandi" : "Password"}<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••••" className="mt-2.5 h-12 w-full rounded-xl border border-[#dfe5eb] bg-[#fbfcfd] px-4 text-[13px] font-normal outline-none transition placeholder:text-[#a5aeba] focus:border-[#0099ff] focus:bg-white focus:ring-4 focus:ring-[#0099ff]/10"/></label>
              <div className="mt-2 text-right"><Link href="/forgot-password" className="text-[11px] font-semibold text-[#005f99] hover:underline">{id ? "Lupa kata sandi?" : "Forgot password?"}</Link></div>
            </div>
            {error && <p role="alert" aria-live="assertive" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[12px] text-red-700">{error}</p>}
            <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#001424] text-[12px] font-bold leading-none !text-white transition hover:bg-[#0b2638] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008eff] disabled:cursor-not-allowed disabled:bg-[#52606c] disabled:text-white">{busy ? (id ? "Sedang masuk..." : "Signing in...") : (id ? "Masuk ke akun" : "Sign in")}<ArrowRight size={15}/></button>
          </form>
          <p className="mt-7 text-center text-[12px] text-[#818b99]">{id ? "Belum punya akun?" : "New to EXGARASI?"} <Link href="/sign-up" className="font-bold text-[#005f99] hover:underline">{id ? "Buat akun" : "Create an account"}</Link></p>
        </div>
        <p className="pb-3 text-center text-[10px] text-[#a0a9b5]">EXGARASI · {id ? "Marketplace otomotif untuk enthusiast." : "The automotive marketplace for enthusiasts."}</p>
      </section>
    </main>
  );
}
