/** Return a caller-safe message only for explicitly mapped application errors. */
export function publicErrorMessage(
  error: unknown,
  fallback: string,
  knownMessages: Record<string, string> = {},
) {
  const message = error instanceof Error ? error.message : "";
  return Object.prototype.hasOwnProperty.call(knownMessages, message)
    ? knownMessages[message]
    : fallback;
}
