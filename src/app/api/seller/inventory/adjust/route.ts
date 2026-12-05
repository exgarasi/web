import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { parseInventoryAdjustmentInput } from "@/lib/inventory-adjustment";
import { readSellerJsonBody } from "@/lib/seller-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MEMBER_ROLES = new Set(["owner", "manager", "catalog", "fulfillment"]);

export async function POST(request: Request) {
  const parsedBody = await readSellerJsonBody(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error === "too_large" ? "Permintaan terlalu besar." : "Data penyesuaian stok tidak valid." }, { status: parsedBody.error === "too_large" ? 413 : 400 });
  }

  const body = parsedBody.value as {
    listingId?: unknown;
    quantityDelta?: unknown;
    note?: unknown;
  } | null;

  const parsed = parseInventoryAdjustmentInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { listingId, quantityDelta, note } = parsed.value;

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

