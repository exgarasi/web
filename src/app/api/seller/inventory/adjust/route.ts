import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ADJUSTMENT = 100_000;
const ALLOWED_MEMBER_ROLES = new Set(["owner", "manager", "catalog", "fulfillment"]);

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);\n  if (Number.isFinite(contentLength) && contentLength > 16 * 1024) {\n    return NextResponse.json({ error: "Permintaan terlalu besar." }, { status: 413 });\n  }\n\n  const body = await request.json().catch(() => null) as {
    listingId?: unknown;
    quantityDelta?: unknown;
    note?: unknown;
  } | null;

  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  const quantityDelta = body?.quantityDelta;
  const note = typeof body?.note === "string" ? body.note.trim() : "";

  if (!UUID.test(listingId)
    || typeof quantityDelta !== "number"
    || !Number.isSafeInteger(quantityDelta)
    || quantityDelta === 0
    || Math.abs(quantityDelta) > MAX_ADJUSTMENT
    || note.length < 3
    || note.length > 500) {
    return NextResponse.json(
      { error: "Listing, jumlah penyesuaian, atau catatan stok tidak valid." },
      { status: 400 },
    );
  }

  try {
    const result = await withAuthenticatedDb(async (tx, appUserId) => {
      const access = await tx`
        select
          s.owner_user_id,
          sm.member_role,
          public.app_is_admin() as is_admin
        from public.listings l
        join public.stores s on s.id = l.store_id
        left join public.store_members sm
          on sm.store_id = s.id and sm.user_id = ${appUserId}::uuid
        where l.id = ${listingId}::uuid
          and (
            s.owner_user_id = ${appUserId}::uuid
            or sm.user_id is not null
            or public.app_is_admin()
          )
        limit 1
      `;

      const membership = access[0];
      if (!membership) throw new Error("FORBIDDEN");

      const isOwner = String(membership.owner_user_id) === appUserId;
      const isAdmin = membership.is_admin === true;
      const memberRole = membership.member_role == null ? "" : String(membership.member_role);
      if (!isOwner && !isAdmin && !ALLOWED_MEMBER_ROLES.has(memberRole)) {
        throw new Error("FORBIDDEN");
      }

      const adjusted = await tx`
        select public.app_adjust_inventory(
          ${listingId}::uuid,
          ${quantityDelta}::integer,
          ${note}
        ) as physical_stock
      `;
      const inventory = await tx`
        select physical_stock, reserved_stock, available_stock
        from public.inventories
        where listing_id = ${listingId}::uuid
      `;

      return {
        physicalStock: Number(adjusted[0]?.physical_stock),
        reservedStock: Number(inventory[0]?.reserved_stock),
        availableStock: Number(inventory[0]?.available_stock),
      };
    });

    return NextResponse.json({ inventory: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Penyesuaian stok gagal.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "INSUFFICIENT_PHYSICAL_STOCK_FOR_ADJUSTMENT" ? 409
      : message === "AUTHENTICATION_REQUIRED_OR_INVALID_QUANTITY" ? 400
      : 500;

    return NextResponse.json({
      error: publicErrorMessage(error, "Gagal menyesuaikan stok.", {
        UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
        FORBIDDEN: "Akun ini tidak memiliki izin mengelola stok toko.",
        INSUFFICIENT_PHYSICAL_STOCK_FOR_ADJUSTMENT: "Stok fisik tidak boleh lebih kecil dari stok yang sudah dipesan.",
        AUTHENTICATION_REQUIRED_OR_INVALID_QUANTITY: "Jumlah penyesuaian tidak valid.",
      }),
    }, { status });
  }
}
