import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { toCsv } from "@/lib/csv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const csv = await withAuthenticatedDb(async (tx, userId) => {
      const roles = await tx`
        select 1 from public.user_roles
        where user_id=${userId}::uuid and role='seller'
        limit 1
      `;
      if (!roles.length) throw new Error("SELLER_ROLE_REQUIRED");

      const rows = await tx`
        select l.seller_sku, coalesce(l.title_override,p.title) as title,
          l.status::text as status, l.condition::text as condition,
          l.price_amount::text as price_amount, l.currency,
          coalesce(i.physical_stock,0)::text as physical_stock,
          coalesce(i.reserved_stock,0)::text as reserved_stock,
          greatest(coalesce(i.physical_stock,0)-coalesce(i.reserved_stock,0),0)::text as available_stock,
          s.name as store_name, l.created_at
        from public.listings l
        join public.products p on p.id=l.product_id
        join public.stores s on s.id=l.store_id
        left join public.inventories i on i.listing_id=l.id
        where s.owner_user_id=${userId}::uuid
          or exists (
            select 1 from public.store_members sm
            where sm.store_id=s.id and sm.user_id=${userId}::uuid
              and sm.member_role in ('owner','manager','catalog')
          )
        order by s.name,l.created_at desc,l.id
      `;
      return toCsv([
        ["SKU", "Title", "Status", "Condition", "Price", "Currency", "Physical stock", "Reserved stock", "Available stock", "Store", "Created at"],
        ...rows.map((row) => [row.seller_sku, row.title, row.status, row.condition,
          row.price_amount, row.currency, row.physical_stock, row.reserved_stock,
          row.available_stock, row.store_name, row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at]),
      ]);
    });

    return new NextResponse(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="exgarasi-listings.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const status = code === "UNAUTHENTICATED" ? 401 : code === "SELLER_ROLE_REQUIRED" ? 403 : 500;
    return NextResponse.json({ error: status === 500 ? "Gagal mengekspor listing." : "Akses seller diperlukan." }, { status });
  }
}

