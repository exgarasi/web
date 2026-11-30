export function isResendQuotaOrRateLimit(status: number, code: string | null, response: string) {
  const fallbackCodes = new Set([
    "rate_limit_exceeded",
    "daily_quota_exceeded",
    "monthly_quota_exceeded",
  ]);
  return (
    status === 429 ||
    (code !== null && fallbackCodes.has(code)) ||
    /quota|daily.{0,30}limit|monthly.{0,30}limit|sending limit|limit exceeded/i.test(response)
  );
}
