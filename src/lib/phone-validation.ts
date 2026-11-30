export function isValidOptionalPhone(value: string) {
  return value.length <= 30 && (value.length === 0 || /^\\+?[0-9\\s().-]{7,30}$/.test(value));
}
