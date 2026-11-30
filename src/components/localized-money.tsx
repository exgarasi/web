"use client";

import { useLocale } from "@/components/locale-provider";

export function LocalizedMoney({ amount, currency, className }: { amount: number | string; currency: string; className?: string }) {
  const { formatAmount } = useLocale();
  return <span className={className}>{formatAmount(Number(amount), currency)}</span>;
}
