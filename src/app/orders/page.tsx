import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { LocaleText } from "@/components/locale-text";
import { getCurrentUser } from "@/lib/current-user";
import { withAuthenticatedDb } from "@/lib/db-context";
import { ORDER_HISTORY_PAGE_SIZE, parseOrderHistoryPage, sliceOrderHistoryPage } from "@/lib/order-history";
import { OrderHistory } from "./order-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function BuyerOrdersPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?callbackURL=%2Forders");

  const params = await searchParams;
  const page = parseOrderHistoryPage(params.page);

  const orders = await withAuthenticatedDb(tx => tx`
    select o.id, o.order_number, o.status::text as status, p.status::text as payment_status, o.total_amount,
      o.currency, o.placed_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'number', so.sub_order_number,
          'status', so.status::text,
          'store', s.name,
          'courier', sh.courier_code,
          'tracking', sh.tracking_number
        ) order by so.created_at)
        from public.sub_orders so
        join public.stores s on s.id = so.store_id
        left join lateral (
          select courier_code, tracking_number
          from public.shipments
          where sub_order_id = so.id
          order by created_at desc limit 1
        ) sh on true
        where so.order_id = o.id
      ), '[]'::jsonb) as fulfillment
    from public.orders o
    left join lateral (
      select status from public.payments where order_id = o.id order by created_at desc limit 1
    ) p on true
    where o.buyer_user_id = ${user.id}::uuid
    order by o.placed_at desc, o.id desc
    limit ${ORDER_HISTORY_PAGE_SIZE + 1}
    offset ${(page - 1) * ORDER_HISTORY_PAGE_SIZE}
  `);
  const { orders: visibleOrders, hasNextPage } = sliceOrderHistoryPage(orders);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={user.full_name || "EXGARASI member"} email={user.email} roles={user.roles as string[]} active="account" />
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <Link href="/account/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← <LocaleText id="Kembali ke akun" en="Back to account" /></Link>
      <OrderHistory orders={visibleOrders as unknown as React.ComponentProps<typeof OrderHistory>["orders"]} page={page} hasNextPage={hasNextPage} />
    </section>
  </main>;
}
