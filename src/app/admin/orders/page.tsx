import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account-header";
import { AdminWorkspaceNav } from "@/components/admin-workspace-nav";
import { WorkspaceFooter } from "@/components/workspace-footer";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { parseAdminOrderFilters } from "@/lib/admin-dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const labels: Record<string,string> = {
  pending_payment:"Menunggu pembayaran", paid:"Dibayar", processing:"Diproses",
  partially_shipped:"Sebagian dikirim", shipped:"Dikirim", completed:"Selesai",
  cancelled:"Dibatalkan", refunded:"Dikembalikan", partially_refunded:"Pengembalian sebagian",
};

type SearchParams = { q?: string | string[]; status?: string | string[] };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await getAdminAccess("orders.read");
  if (!access) redirect("/");
  const canViewOrderDetails = access.roles.some((role) => role === "admin" || role === "super_admin");
  const filters = parseAdminOrderFilters(await searchParams);
  const searchPattern = filters.search ? `%${filters.search}%` : null;

  const orders = await withAuthenticatedDb(tx => tx`
    select o.id, o.order_number, o.status::text as status, o.total_amount,
      o.currency, o.placed_at, u.full_name as buyer_name, u.email as buyer_email,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'number', so.sub_order_number,
          'status', so.status::text,
          'store', s.name,
          'tracking', sh.tracking_number,
          'courier', sh.courier_code
        ) order by so.created_at)
        from public.sub_orders so
        join public.stores s on s.id=so.store_id
        left join lateral (
          select tracking_number,courier_code from public.shipments
          where sub_order_id=so.id order by created_at desc limit 1
        ) sh on true
        where so.order_id=o.id
      ), '[]'::jsonb) as fulfillment
      from public.orders o
    left join public.users u on ${canViewOrderDetails} and u.id=o.buyer_user_id
    where (${filters.status || null}::text is null or o.status::text = ${filters.status || null}::text)
      and (${searchPattern}::text is null or o.order_number ilike ${searchPattern}::text
        or (${canViewOrderDetails} and (u.full_name ilike ${searchPattern}::text or u.email ilike ${searchPattern}::text)))
    order by o.placed_at desc
    limit 200
  `);

  return <main className="min-h-screen bg-[#f7f9fc] text-[#111827]">
    <AccountHeader name={access.user.full_name || "Administrator"} email={access.user.email} roles={access.roles} active="admin" />
    <AdminWorkspaceNav roles={access.roles} />
    <section className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/admin/dashboard" className="text-xs font-semibold text-sky-700 hover:underline">← Dashboard Admin</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-sky-600">OPERATIONS / ORDERS</p>
      <h1 className="mt-2 text-3xl font-black">Pengawasan pesanan</h1>
      <p className="mt-2 text-sm text-gray-500">Pantau pembayaran, status pemenuhan Seller, dan nomor tracking. Halaman ini bersifat read-only.</p>
      <form method="get" className="mt-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="order-search">Cari order{canViewOrderDetails ? ", nama, atau email pembeli" : " berdasarkan nomor order"}
          <input id="order-search" name="q" type="search" maxLength={80} defaultValue={filters.search} placeholder="Nomor order" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-gray-600" htmlFor="order-status">Status
          <select id="order-status" name="status" defaultValue={filters.status} className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600">
            <option value="">Semua status</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button className="rounded-lg bg-[#001424] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Terapkan filter</button>
        <Link href="/admin/orders" className="rounded-lg border border-[#001424] bg-[#001424] px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-[#005A91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008EFF]">Reset</Link>
      </form>
      <p className="mt-3 text-xs text-gray-500">{filters.search || filters.status ? `Hasil: ${orders.length} · ` : ""}Menampilkan maksimal 200 order terbaru yang cocok. Persempit filter jika hasil yang dicari belum terlihat.</p>
      <div className="mt-7 space-y-3">
        {orders.length===0 ? <div className="rounded-2xl border bg-white p-10 text-center text-sm text-gray-500">{filters.search || filters.status ? "Tidak ada order yang cocok dengan filter ini." : "Belum ada pesanan."}</div> : orders.map(order => {
          const fulfillment = Array.isArray(order.fulfillment) ? order.fulfillment as {number:string;status:string;store:string;tracking:string|null;courier:string|null}[] : [];
          return <article key={String(order.id)} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <div><h2 className="font-bold">{canViewOrderDetails ? <Link href={`/admin/orders/${String(order.id)}`} className="hover:text-sky-700 hover:underline">{String(order.order_number)}</Link> : String(order.order_number)}</h2>{canViewOrderDetails ? <p className="mt-1 text-xs text-gray-500">{String(order.buyer_name)} · {String(order.buyer_email)}</p> : null}<p className="mt-1 text-xs text-gray-500">{new Date(String(order.placed_at)).toLocaleString("id-ID")}</p></div>
              <div className="text-right"><span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700">{labels[String(order.status)]??String(order.status)}</span><p className="mt-2 text-sm font-bold">{new Intl.NumberFormat("id-ID",{style:"currency",currency:String(order.currency).trim(),maximumFractionDigits:0}).format(Number(order.total_amount))}</p></div>
            </div>
            {fulfillment.length ? <div className="mt-4 space-y-2 border-t pt-4">
              {fulfillment.map(item=><div key={item.number} className="flex flex-wrap justify-between gap-2 text-xs"><span>{item.store} · {item.number}</span><span className="font-semibold">{labels[item.status]??item.status}{item.tracking ? ` · ${item.courier?.toUpperCase()??""} ${item.tracking}` : ""}</span></div>)}
            </div> : <p className="mt-4 border-t pt-4 text-xs text-gray-500">Belum ada sub-pesanan.</p>}
          </article>;
        })}
      </div>
    </section>
    <WorkspaceFooter workspace="Admin" />
  </main>;
}

