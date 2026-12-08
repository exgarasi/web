import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { resolvePublicImageUrl } from "@/lib/image-url";
import { publicErrorMessage } from "@/lib/public-error";
import { readBoundedJsonBody } from "@/lib/bounded-json";
import { isValidCartItemQuantity, MAX_CART_ITEM_QUANTITY } from "@/lib/cart-quantity";
import { isVehicleProductType } from "@/lib/catalog-query";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsedBody = await readBoundedJsonBody(request, 8 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? "Permintaan terlalu besar." : "Data keranjang tidak valid." }, { status: parsedBody.status });
  }
  const body = parsedBody.value as { listingId?: unknown; quantity?: unknown; intent?: unknown } | null;
  const listingId = typeof body?.listingId === "string" ? body.listingId : "";
  const rawQuantity = body?.quantity;
  const quantity = rawQuantity === undefined ? 1 : typeof rawQuantity === "number" ? rawQuantity : Number.NaN;
  const intent = body?.intent ?? "cart";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(listingId)
    || !isValidCartItemQuantity(quantity)
    || !["cart", "buy_now"].includes(String(intent))) {
    return NextResponse.json({ error: "Produk atau jumlah tidak valid." }, { status: 400 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx, appUserId) => {
      // Serialize every cart write per buyer to prevent checkout/mutation races.
      await tx`select pg_advisory_xact_lock(hashtextextended(${appUserId}::text, 0))`;
      // Avoid SELECT FOR UPDATE here: buyers have public SELECT access, but listing UPDATE is store/Admin-only under RLS.
      const listings = await tx`
        select l.id, p.product_type::text as product_type,
          coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::int as stock
        from public.listings l
        join public.products p on p.id=l.product_id
        join public.stores s on s.id=l.store_id
        left join public.inventories i on i.listing_id=l.id
        where l.id=${listingId}::uuid and l.status='active'
          and s.status='active' and p.moderation_status='approved'
      `;
      if (!listings.length) throw new Error("PRODUCT_UNAVAILABLE");
      if (isVehicleProductType(String(listings[0].product_type ?? ""))) throw new Error("VEHICLE_NOT_PURCHASABLE");
      const stock = Number(listings[0].stock ?? 0);
      if (stock < 1) throw new Error("OUT_OF_STOCK");

      const carts = await tx`
        select id from public.carts
        where user_id=${appUserId}::uuid
          and status='active'
        order by created_at desc for update
      `;
      if (intent === "buy_now" && carts.length > 0) {
        const existingItems = await tx`
          select ci.id from public.cart_items ci
          join public.carts c on c.id=ci.cart_id
          where c.user_id=${appUserId}::uuid and c.status='active'
          limit 1 for update of ci
        `;
        if (existingItems.length) throw new Error("CART_NOT_EMPTY");
      }
      const cart = carts[0] ?? (await tx`
        insert into public.carts(user_id,status)
        values(public.app_current_user_id(),'active') returning id
      `)[0];
      const existing = await tx`
        select id, quantity from public.cart_items
        where cart_id=${cart.id}::uuid and listing_id=${listingId}::uuid
        for update
      `;
      const nextQuantity = Number(existing[0]?.quantity ?? 0) + quantity;
      if (nextQuantity > MAX_CART_ITEM_QUANTITY) throw new Error("CART_ITEM_QUANTITY_LIMIT");
      if (nextQuantity > stock) throw new Error("INSUFFICIENT_STOCK");
      if (existing.length) {
        await tx`update public.cart_items set quantity=${nextQuantity} where id=${existing[0].id}::uuid`;
      } else {
        await tx`insert into public.cart_items(cart_id,listing_id,quantity) values(${cart.id}::uuid,${listingId}::uuid,${quantity})`;
      }
      const count = await tx`select coalesce(sum(quantity),0)::int as item_count from public.cart_items where cart_id=${cart.id}::uuid`;
      return { cartId: String(cart.id), itemCount: Number(count[0].item_count), quantity: nextQuantity };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menambahkan produk ke keranjang.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "PRODUCT_UNAVAILABLE" ? 404
      : ["OUT_OF_STOCK", "INSUFFICIENT_STOCK", "CART_NOT_EMPTY", "CART_ITEM_QUANTITY_LIMIT", "VEHICLE_NOT_PURCHASABLE"].includes(message) ? 409 : 500;
    return NextResponse.json({ code: ["CART_NOT_EMPTY", "CART_ITEM_QUANTITY_LIMIT", "VEHICLE_NOT_PURCHASABLE"].includes(message) ? message : undefined, error: publicErrorMessage(error, "Gagal menambahkan produk ke keranjang.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      PRODUCT_UNAVAILABLE: "Produk tidak tersedia.",
      OUT_OF_STOCK: "Stok produk habis.",
      INSUFFICIENT_STOCK: "Jumlah melebihi stok yang tersedia.",
      CART_NOT_EMPTY: "Keranjang Anda masih berisi produk. Selesaikan dari keranjang, atau kosongkan sebelum memakai Beli sekarang.",
      CART_ITEM_QUANTITY_LIMIT: `Maksimal ${MAX_CART_ITEM_QUANTITY} unit untuk satu produk dalam keranjang.`,
      VEHICLE_NOT_PURCHASABLE: "Kendaraan hanya dapat ditanyakan langsung kepada penjual dan tidak dapat dibeli melalui keranjang marketplace.",
    }) }, { status });
  }
}


export async function GET() {
  try {
    const items = await withAuthenticatedDb(async (tx, appUserId) => tx`
      select ci.id as item_id, ci.quantity, l.id as listing_id, p.product_type::text as product_type,
        coalesce(l.title_override,p.title) as title, l.seller_sku as sku,
        l.price_amount::text as price_amount, l.currency, l.condition::text as condition,
        coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0)::int as stock,
        (select li.object_key from public.listing_images li where li.listing_id=l.id order by li.sort_order,li.created_at limit 1) as image_key,
        s.name as store_name
      from public.carts c
      join public.cart_items ci on ci.cart_id=c.id
      join public.listings l on l.id=ci.listing_id
      join public.products p on p.id=l.product_id
      join public.stores s on s.id=l.store_id
      left join public.inventories i on i.listing_id=l.id
      where c.user_id=${appUserId}::uuid and c.status='active'
      order by ci.created_at desc
    `);
    return NextResponse.json({ items: items.map((item) => ({ ...item, image_url: resolvePublicImageUrl(item.image_key ? String(item.image_key) : null) })) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memuat keranjang.";
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal memuat keranjang.", { UNAUTHENTICATED: "Silakan masuk terlebih dahulu." }) }, { status: message === "UNAUTHENTICATED" ? 401 : 500 });
  }
}

export async function PATCH(request: Request) {
  const parsedBody = await readBoundedJsonBody(request, 8 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? "Permintaan terlalu besar." : "Item keranjang tidak valid." }, { status: parsedBody.status });
  }
  const body = parsedBody.value as { itemId?: unknown; quantity?: unknown } | null;
  const itemId = typeof body?.itemId === "string" ? body.itemId : "";
  const quantity = typeof body?.quantity === "number" ? body.quantity : Number.NaN;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(itemId)
    || !isValidCartItemQuantity(quantity)) {
    return NextResponse.json({ error: "Item atau jumlah tidak valid." }, { status: 400 });
  }
  try {
    await withAuthenticatedDb(async (tx, appUserId) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${appUserId}::text, 0))`;
      const rows = await tx`
        select ci.id, coalesce(i.available_stock,i.physical_stock-i.reserved_stock,0)::int as stock
        from public.cart_items ci join public.carts c on c.id=ci.cart_id
        join public.listings l on l.id=ci.listing_id
        left join public.inventories i on i.listing_id=l.id
        where ci.id=${itemId}::uuid and c.user_id=${appUserId}::uuid
          and c.status='active' and l.status='active'
        for update of ci
      `;
      if (!rows.length) throw new Error("CART_ITEM_NOT_FOUND");
      if (quantity > Number(rows[0].stock ?? 0)) throw new Error("INSUFFICIENT_STOCK");
      await tx`update public.cart_items set quantity=${quantity} where id=${itemId}::uuid`;
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengubah jumlah.";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "CART_ITEM_NOT_FOUND" ? 404 : message === "INSUFFICIENT_STOCK" ? 409 : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal mengubah jumlah.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      CART_ITEM_NOT_FOUND: "Item tidak ditemukan.",
      INSUFFICIENT_STOCK: "Jumlah melebihi stok yang tersedia.",
    }) }, { status });
  }
}

export async function DELETE(request: Request) {
  const itemId = new URL(request.url).searchParams.get("itemId") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(itemId)) {
    return NextResponse.json({ error: "Item tidak valid." }, { status: 400 });
  }
  try {
    const removed = await withAuthenticatedDb(async (tx, appUserId) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${appUserId}::text, 0))`;
      return tx`
        delete from public.cart_items ci using public.carts c
        where ci.cart_id=c.id and ci.id=${itemId}::uuid
          and c.user_id=${appUserId}::uuid and c.status='active'
        returning ci.id
      `;
    });
    if (!removed.length) return NextResponse.json({ error: "Item tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menghapus produk.";
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal menghapus produk.", { UNAUTHENTICATED: "Silakan masuk terlebih dahulu." }) }, { status: message === "UNAUTHENTICATED" ? 401 : 500 });
  }
}
