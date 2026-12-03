import { normalizeWhatsAppPhone } from "@/lib/seller-whatsapp-otp";

export type ProductWhatsAppInput = {
  phone?: string | null;
  storeName: string;
  productName: string;
  productUrl: string;
  locale: "id" | "en";
};

/** Builds a WhatsApp link only for a valid Indonesian number and an absolute web URL. */
export function buildProductWhatsAppHref(input: ProductWhatsAppInput): string | null {
  const phone = normalizeWhatsAppPhone(input.phone ?? "");
  const storeName = input.storeName.trim();
  const productName = input.productName.trim();
  if (!phone || !storeName || !productName) return null;

  let productUrl: URL;
  try {
    productUrl = new URL(input.productUrl);
  } catch {
    return null;
  }
  if (productUrl.protocol !== "https:" && productUrl.protocol !== "http:") return null;

  const canonicalUrl = productUrl.toString();
  const message = input.locale === "id"
    ? `Halo ${storeName}, saya ingin bertanya tentang produk ini: ${productName} — ${canonicalUrl}`
    : `Hi ${storeName} Studio, I have a question about this product: ${productName} — ${canonicalUrl}`;

  return `https://wa.me/${phone.slice(1)}?text=${encodeURIComponent(message)}`;
}
