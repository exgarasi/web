type CheckoutFailure = { code: string; status: number; message: string };

const knownFailures: Record<string, Omit<CheckoutFailure, "code">> = {
  UNAUTHENTICATED: { status: 401, message: "Silakan masuk terlebih dahulu." },
  ADDRESS_NOT_FOUND: { status: 404, message: "Alamat pengiriman tidak ditemukan." },
  CART_EMPTY: { status: 400, message: "Keranjang belanja kosong." },
  CART_EMPTY_OR_UNAVAILABLE: { status: 409, message: "Produk di keranjang sudah tidak tersedia." },
  INSUFFICIENT_STOCK: { status: 409, message: "Stok produk tidak mencukupi." },
  MIXED_CURRENCY_CART: { status: 409, message: "Pisahkan produk IDR dan USD menjadi transaksi berbeda." },
  PAYMENT_METHOD_CURRENCY_UNSUPPORTED: { status: 400, message: "QRIS hanya dapat digunakan untuk transaksi IDR." },
  COMMISSION_RULE_MISSING: { status: 409, message: "Komisi toko belum dikonfigurasi. Hubungi admin EXGARASI." },
  INVALID_PAYMENT_METHOD: { status: 400, message: "Metode pembayaran tidak valid." },
  INVALID_IDEMPOTENCY_KEY: { status: 400, message: "Kunci transaksi tidak valid." },
  VEHICLE_NOT_PURCHASABLE: { status: 409, message: "Kendaraan hanya dapat ditanyakan langsung kepada penjual dan tidak dapat dibeli melalui checkout marketplace." },
};

export function mapCheckoutFailure(error: unknown): CheckoutFailure {
  const message = error instanceof Error ? error.message : "";
  const code = Object.keys(knownFailures).find((candidate) => message.includes(candidate));
  return code
    ? { code, ...knownFailures[code] }
    : { code: "CHECKOUT_FAILED", status: 500, message: "Terjadi kesalahan saat membuat pesanan." };
}
