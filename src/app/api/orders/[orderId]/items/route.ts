import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isOrderId, mapOrderItemRow, type OrderItemQueryRow } from "@/lib/order-item-details";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!isOrderId(orderId)) return NextResponse.json({ error: "Nomor pesanan tidak valid." }, { status: 400 });

  try {
    const items = await withAuthenticatedDb(async (tx, buyerUserId) => {
      const ownedOrder = await tx`
        select id from public.orders
        where id = ${orderId}::uuid and buyer_user_id = ${buyerUserId}::uuid
        limit 1
      `;
      if (!ownedOrder[0]) return null;

      const rows = await tx`
        select oi.id, so.sub_order_number, s.name as store_name,
          oi.product_title_snapshot, oi.seller_sku_snapshot,
          oi.condition_snapshot::text as condition_snapshot,
          oi.quantity, oi.unit_price_amount::text as unit_price_amount,
          oi.line_total_amount::text as line_total_amount,
          first_image.object_key as image_key, first_image.alt_text as image_alt,
          (select array_agg(li.object_key order by li.sort_order asc, li.created_at asc)
            from public.listing_images li where li.listing_id = oi.listing_id) as image_keys,
          c.name as category_name, b.name as brand_name,
          p.attributes as product_attributes, l.attributes as listing_attributes
        from public.order_items oi
        join public.sub_orders so on so.id = oi.sub_order_id
        join public.stores s on s.id = so.store_id
        left join public.listings l on l.id = oi.listing_id
        left join public.products p on p.id = oi.product_id
        left join public.categories c on c.id = p.category_id
        left join public.brands b on b.id = p.brand_id
        left join lateral (
          select li.object_key, li.alt_text from public.listing_images li
          where li.listing_id = oi.listing_id
          order by li.sort_order asc, li.created_at asc limit 1
        ) first_image on true
        where so.order_id = ${orderId}::uuid
        order by s.name asc, so.created_at asc, oi.created_at asc, oi.id asc
      `;
      return rows.map((row) => mapOrderItemRow(row as unknown as OrderItemQueryRow));
    });

    if (items === null) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const unauthenticated = error instanceof Error && error.message === "UNAUTHENTICATED";
    return NextResponse.json(
      { error: unauthenticated ? "Silakan masuk terlebih dahulu." : "Gagal memuat rincian barang pesanan." },
      { status: unauthenticated ? 401 : 500 },
    );
  }
}
