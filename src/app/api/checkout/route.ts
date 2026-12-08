import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { mapCheckoutFailure } from "@/lib/checkout-errors";
import { readBoundedJsonBody } from "@/lib/bounded-json";
import { checkoutPaymentCurrencyError } from "@/lib/checkout-payment-policy";

export const runtime = "nodejs";

export async function GET() {
  try {
    const data = await withAuthenticatedDb(async (tx, userId) => {
      const [addresses, cart] = await Promise.all([
        tx`
          select id, recipient_name, phone, address_line, village, district,
            city, province, postal_code, country_code, is_default
          from public.addresses
          where user_id = ${userId}::uuid
          order by is_default desc, created_at desc
        `,
        tx`
          select count(*)::int as item_count,
            coalesce(sum(ci.quantity * l.price_amount), 0)::text as subtotal,
            min(l.currency)::text as currency,
            count(distinct l.currency)::int as currency_count,
            count(*) filter (where p.product_type in ('cars','motorcycles','bicycles','scooters'))::int as vehicle_item_count,
            bool_and(l.status = 'active' and p.moderation_status = 'approved' and s.status = 'active') as available
          from public.carts c
          join public.cart_items ci on ci.cart_id = c.id
          join public.listings l on l.id = ci.listing_id
          join public.products p on p.id = l.product_id
          join public.stores s on s.id = l.store_id
          where c.user_id = ${userId}::uuid and c.status = 'active'
        `,
      ]);
      return { addresses, cart: cart[0] ?? { item_count: 0, subtotal: "0", currency: null, currency_count: 0, vehicle_item_count: 0, available: false } };
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memuat checkout.";
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal memuat checkout.", { UNAUTHENTICATED: "Silakan masuk terlebih dahulu." }) }, { status: message === "UNAUTHENTICATED" ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  const parsedBody = await readBoundedJsonBody(request, 8 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? "Permintaan terlalu besar." : "Data checkout tidak valid." }, { status: parsedBody.status });
  }
  const body = parsedBody.value && typeof parsedBody.value === "object" && !Array.isArray(parsedBody.value)
    ? parsedBody.value as { addressId?: unknown; paymentMethod?: unknown; idempotencyKey?: unknown }
    : null;
  const addressId = typeof body?.addressId === "string" ? body.addressId : "";
  const paymentMethod = body?.paymentMethod === "manual_qris" ? "manual_qris"
    : body?.paymentMethod === "manual_bank_transfer" ? "manual_bank_transfer" : "";
  const idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey : "";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(addressId) || !paymentMethod || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    return NextResponse.json({ error: "Data checkout tidak valid." }, { status: 400 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx, appUserId) => {
      // Serialize checkout with all cart item mutations for this buyer.
      await tx`select pg_advisory_xact_lock(hashtextextended(${appUserId}::text, 0))`;

      // Preserve idempotent retries: the database RPC returns the original order
      // before looking at the buyer's current cart.
      const existingOrder = await tx`
        select id from public.orders
        where buyer_user_id = ${appUserId}::uuid
          and idempotency_key = ${idempotencyKey}::text
        limit 1
      `;

      if (!existingOrder.length) {
        const cartCurrency = await tx`
          select
            (select count(*)::int
             from public.carts c0
             join public.cart_items ci0 on ci0.cart_id = c0.id
             where c0.user_id = ${appUserId}::uuid and c0.status = 'active') as cart_item_count,
            count(ci.id)::int as eligible_item_count,
            count(distinct l.currency)::int as currency_count,
            min(l.currency)::text as currency
          from public.carts c
          join public.cart_items ci on ci.cart_id = c.id
          join public.listings l on l.id = ci.listing_id and l.status = 'active'
          join public.products p on p.id = l.product_id and p.moderation_status = 'approved'
          join public.stores s on s.id = l.store_id and s.status = 'active'
          join public.inventories i on i.listing_id = l.id
          where c.user_id = ${appUserId}::uuid and c.status = 'active'
        `;
        const cart = cartCurrency[0];
        const eligibleCount = Number(cart?.eligible_item_count ?? 0);
        const totalCount = Number(cart?.cart_item_count ?? 0);
        if (eligibleCount > 0 && eligibleCount === totalCount && Number(cart?.currency_count) === 1) {
          const currencyError = checkoutPaymentCurrencyError(paymentMethod, [String(cart.currency)]);
          if (currencyError) throw new Error(currencyError);
        }
      }

      const rows = await tx`
        select public.create_order_from_cart(
          ${addressId}::uuid,
          ${paymentMethod}::text,
          ${idempotencyKey}::text
        ) as order_data
      `;
      return rows[0]?.order_data ?? null;
    });
    return NextResponse.json({ success: true, order: result }, { status: 201 });
  } catch (error) {
    const mapped = mapCheckoutFailure(error);
    if (mapped.code === "UNAUTHENTICATED") {
      return NextResponse.json({ error: publicErrorMessage(error, mapped.message) }, { status: mapped.status });
    }
    return NextResponse.json({ error: mapped.message, code: mapped.code }, { status: mapped.status });
  }
}
