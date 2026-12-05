import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { readSellerJsonBody } from "@/lib/seller-json";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = await readSellerJsonBody(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error === "too_large" ? "Permintaan terlalu besar." : "Data undangan tidak valid." }, { status: parsed.error === "too_large" ? 413 : 400 });
  const body = parsed.value && typeof parsed.value === "object" ? parsed.value as Record<string, unknown> : null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const storeName = typeof body?.storeName === "string" ? body.storeName.trim() : "";
  const storeSlug = typeof body?.storeSlug === "string" ? body.storeSlug.trim().toLowerCase() : "";
  if (!token || !storeName || !storeSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(storeSlug))
    return NextResponse.json({ error: "Token, store name, and valid store slug are required." }, { status: 400 });
  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const store = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`select * from public.app_accept_seller_invitation(${tokenHash},${storeName},${storeSlug})`;
      return rows[0];
    });
    return NextResponse.json({ store, status: "pending_review" }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not accept invitation.";
    const status = ["UNAUTHENTICATED", "AUTHENTICATION_REQUIRED"].includes(message) ? 401 : message.includes("unique") ? 409 : 400;
    const publicMessage = ["UNAUTHENTICATED", "AUTHENTICATION_REQUIRED"].includes(message)
      ? "Silakan masuk terlebih dahulu."
      : status === 409
        ? "Nama toko tersebut sudah digunakan."
        : "Undangan tidak valid, sudah kedaluwarsa, atau sudah digunakan.";
    return NextResponse.json({ error: publicMessage }, { status });
  }
}

