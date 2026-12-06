export type AddressBookLoadState = "loading" | "error" | "empty" | "list";

export function getAddressBookLoadState(loading: boolean, error: string, addressCount: number): AddressBookLoadState {
  if (loading && addressCount === 0) return "loading";
  if (error && addressCount === 0) return "error";
  if (addressCount === 0) return "empty";
  return "list";
}
