export function listingImageSortOrders(existingCount: number, uploadCount: number): number[] | null {
  if (!Number.isInteger(existingCount) || !Number.isInteger(uploadCount)
    || existingCount < 0 || uploadCount < 1 || existingCount + uploadCount > 5) return null;
  return Array.from({ length: uploadCount }, (_, index) => existingCount + index);
}
