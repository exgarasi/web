export const SELLER_IMAGE_MAX_COUNT = 5;
export const SELLER_IMAGE_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const SELLER_IMAGE_MAX_TOTAL_BYTES = 20 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type SellerImageUploadOutcome =
  | { kind: "success"; uploaded: number }
  | { kind: "failure"; message: string }
  | { kind: "unknown" };

export function classifySellerImageUploadOutcome(input: {
  status: number | null;
  bodyParsed: boolean;
  ok: boolean;
  uploaded?: number;
  error?: string;
}): SellerImageUploadOutcome {
  if (input.status === null || !input.bodyParsed) return { kind: "unknown" };
  if (input.ok && Number.isInteger(input.uploaded) && Number(input.uploaded) > 0) {
    return { kind: "success", uploaded: Number(input.uploaded) };
  }
  if (input.ok) return { kind: "unknown" };
  return { kind: "failure", message: input.error || "Foto gagal diunggah. Periksa pilihan lalu coba lagi." };
}

export function validateSellerImageSelection(files: readonly Pick<File, "size" | "type">[], existingCount: number): string | null {
  if (!Number.isInteger(existingCount) || existingCount < 0 || existingCount > SELLER_IMAGE_MAX_COUNT) {
    return "Jumlah foto galeri tidak valid. Muat ulang halaman sebelum mencoba lagi.";
  }
  if (existingCount >= SELLER_IMAGE_MAX_COUNT) return "Galeri sudah mencapai batas 5 foto.";
  if (files.length === 0) return null;
  if (files.length > SELLER_IMAGE_MAX_COUNT - existingCount) {
    return `Pilih maksimal ${SELLER_IMAGE_MAX_COUNT - existingCount} foto lagi.`;
  }
  if (files.some((file) => file.size <= 0 || file.size > SELLER_IMAGE_MAX_FILE_BYTES)) {
    return "Setiap foto harus berukuran lebih dari 0 dan maksimal 8 MB.";
  }
  if (files.some((file) => !ALLOWED_IMAGE_TYPES.has(file.type))) {
    return "Pilih foto JPG, PNG, atau WebP.";
  }
  if (files.reduce((total, file) => total + file.size, 0) > SELLER_IMAGE_MAX_TOTAL_BYTES) {
    return "Total ukuran foto maksimal 20 MB per unggahan.";
  }
  return null;
}
