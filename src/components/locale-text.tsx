"use client";

import { useLocale } from "@/components/locale-provider";

export function LocaleText({ id, en, className }: { id: string; en: string; className?: string }) {
  const { locale } = useLocale();
  return <>{className ? <span className={className}>{locale === "id" ? id : en}</span> : locale === "id" ? id : en}</>;
}
