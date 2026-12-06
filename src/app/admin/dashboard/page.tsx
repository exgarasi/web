import { redirect } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  LayoutDashboard,
  Package,
  Settings2,
  ShoppingBag,
  Store,
  Users,
} from "lucide-react";
import { getAdminAccess } from "@/lib/admin-permissions";
import { getCurrentUser } from "@/lib/current-user";
import { roleHasPermission } from "@/lib/admin-role-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { SellerInviteForm } from "./invite-form";
import { AccountHeader } from "@/components/account-header";
import { LocaleText } from "@/components/locale-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const navigation = [
  { label: "Dasbor", labelEn: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, active: true },
  { label: "Katalog produk", labelEn: "Product catalog", href: "/admin/catalog", icon: Package },
  { label: "Inventaris", labelEn: "Inventory", href: "/admin/inventory", icon: Boxes },
  { label: "Penjualan", labelEn: "Sales", icon: ShoppingBag, soon: true },
  { label: "Pesanan", labelEn: "Orders", href: "/admin/orders", icon: ClipboardList },
  { label: "Verifikasi pembayaran", labelEn: "Payment review", href: "/admin/payments", icon: Activity },
  { label: "Pelanggan", labelEn: "Customers", href: "/admin/customers", icon: Users },
  { label: "Mitra penjual", labelEn: "Seller partners", href: "/admin/seller-verifications", icon: Store },
];

function MetricCard({
  label,
  value,
  helper,
  labelEn,
  helperEn,
  icon: Icon,
}: {
  label: string;
  value: number;
  helper: string;
  labelEn?: string;
  helperEn?: string;
  icon: React.ElementType;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm shadow-gray-100/70">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-gray-500"><LocaleText id={label} en={labelEn ?? label} /></p>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-gray-950">{value.toLocaleString("id-ID")}</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
          <Icon size={19} strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-4 text-xs text-gray-400"><LocaleText id={helper} en={helperEn ?? helper} /></p>
    </section>
  );
}

export default async function AdminDashboard() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.status !== "active") {
    redirect("/sign-in?callbackURL=%2Fadmin%2Fdashboard");
  }
  const access = await getAdminAccess("dashboard.read");
  if (!access) redirect("https://exgarasi.id/account/dashboard");
  const { user, roles, activeRole: activeAdminRole } = access;
  const canReadSellers = roles.some((role) => roleHasPermission(role, "sellers.read"));
  const canReadCatalog = roles.some((role) => roleHasPermission(role, "catalog.read"));
  const canReadOrders = roles.some((role) => roleHasPermission(role, "orders.read"));
  const canInviteSellers = roles.some((role) => roleHasPermission(role, "sellers.invite"));
  const canAdminSellers = roles.some((role) => roleHasPermission(role, "sellers.admin"));
  const canVerifyPayments = roles.some((role) => roleHasPermission(role, "payments.verify"));
  const canReadPlatform = roles.some((role) => role === "admin" || role === "super_admin");
  const canManageCustomers = roles.some((role) => roleHasPermission(role, "users.manage"));

  const metrics = await withAuthenticatedDb(async (tx) => {
    const [sellers, listings, orders, customers, revenue, commission] = await Promise.all([
      canReadSellers ? tx`select count(*)::int as count from public.stores where store_type = 'partner'` : Promise.resolve([]),
      canReadCatalog ? tx`select count(*)::int as count from public.listings` : Promise.resolve([]),
      canReadOrders ? tx`select count(*)::int as count from public.orders` : Promise.resolve([]),
      canManageCustomers && canReadPlatform ? tx`select count(*)::int as count from public.users u where exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='buyer')` : Promise.resolve([]),
      canReadPlatform ? tx`select coalesce(sum(total_amount),0)::text as amount from public.orders where currency='IDR' and status in ('paid','processing','partially_shipped','shipped','completed') and placed_at >= date_trunc('month',now())` : Promise.resolve([]),
      canReadPlatform ? tx`select coalesce(sum(commission_amount),0)::text as amount from public.sub_orders so join public.orders o on o.id=so.order_id where o.currency='IDR' and o.status in ('paid','processing','partially_shipped','shipped','completed') and o.placed_at >= date_trunc('month',now())` : Promise.resolve([]),
    ]);
    return {
      sellers: Number(sellers[0]?.count ?? 0),
      listings: Number(listings[0]?.count ?? 0),
      orders: Number(orders[0]?.count ?? 0),
      customers: Number(customers[0]?.count ?? 0),
      revenue: Number(revenue[0]?.amount ?? 0),
      commission: Number(commission[0]?.amount ?? 0),
    };
  });
  const visibleNavigation = navigation.filter((item) =>
    item.active
    || (item.href === "/admin/catalog" && canReadCatalog)
    || (item.href === "/admin/inventory" && canReadCatalog)
    || (item.href === "/admin/seller-verifications" && canAdminSellers)
    || (item.href === "/admin/payments" && canVerifyPayments)
    || (item.href === "/admin/orders" && canReadOrders && canReadPlatform)
    || (item.href === "/admin/customers" && canManageCustomers),
  );

  return (
    <>
      <AccountHeader name={user.full_name || "Administrator"} email={user.email} roles={roles} active="admin" />
      <div className="min-h-screen bg-[#f7f9fc] text-gray-950 lg:flex">
      <aside className="border-b border-gray-200 bg-white lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center gap-3 border-b border-gray-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0099ff] text-sm font-black text-white">EX</div>
          <div>
            <p className="text-sm font-bold tracking-wide">EXGARASI</p>
            <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-gray-400">Control Center</p>
          </div>
        </div>
        <div className="px-4 py-5">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-gray-400"><LocaleText id="Workspace" en="Workspace" /></p>
          <nav className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {visibleNavigation.map((item) => {
              const Icon = item.icon;
              return item.active ? (
                <a key={item.label} href={item.href} className="flex items-center gap-3 rounded-xl bg-sky-50 px-3 py-2.5 text-sm font-semibold text-[#0088e6]">
                  <Icon size={17} />{item.label}
                </a>
              ) : item.href ? (
                <a key={item.label} href={item.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-sky-50 hover:text-sky-700">
                  <Icon size={17} />{item.label}
                </a>
              ) : (
                <div key={item.label} aria-disabled="true" title="Segera hadir" className="flex cursor-not-allowed items-center justify-between rounded-xl px-3 py-2.5 text-sm text-gray-400">
                  <span className="flex items-center gap-3"><Icon size={17} /><LocaleText id={item.label} en={item.labelEn} /></span>
                  <span className="hidden text-[9px] font-semibold uppercase tracking-wider lg:inline">Soon</span>
                </div>
              );
            })}
          </nav>
        </div>
        <div className="mt-auto hidden border-t border-gray-100 p-4 lg:block">
          <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-600">
              {(user.full_name || user.email || "A").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{user.full_name || "Administrator"}</p>
              <p className="truncate text-[10px] text-gray-500">{user.email}</p>
            </div>
            <Settings2 size={15} className="ml-auto shrink-0 text-gray-400" />
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 lg:ml-64">
        <header className="flex min-h-16 items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
          <div>
            <p className="text-xs text-gray-400">EXGARASI / Admin</p>
            <p className="mt-0.5 text-sm font-semibold"><LocaleText id="Dashboard overview" en="Dashboard overview" /></p>
          </div>
          <div className="flex items-center gap-2"><span className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold capitalize text-sky-700">{activeAdminRole?.replace("_", " ")}</span><span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><LocaleText id="Ruang admin" en="Admin workspace" /></span></div>
        </header>

        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-[#0099ff]">Overview</p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"><LocaleText id="Selamat datang" en="Welcome" />, {user.full_name || "Admin"}</h1>
              <p className="mt-2 text-sm text-gray-500"><LocaleText id="Pantau ekosistem EXGARASI dari satu tempat." en="Monitor the EXGARASI ecosystem from one place." /></p>
              <p className="mt-3 inline-flex rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600">Hak akses aktif: <span className="ml-1 font-semibold capitalize text-gray-900">{activeAdminRole?.replace("_", " ")}</span></p>
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-400"><Activity size={15} /> Data langsung dari database</div>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {canReadSellers && <MetricCard label="Mitra penjual" labelEn="Seller partners" value={metrics.sellers} helper="Jumlah toko partner terdaftar" helperEn="Registered partner stores" icon={Store} />}
            {canReadCatalog && <MetricCard label="Daftar produk" labelEn="Product listings" value={metrics.listings} helper="Listing produk yang tercatat" helperEn="Listings recorded in the system" icon={Package} />}
            {canReadOrders && <MetricCard label="Total pesanan" labelEn="Total orders" value={metrics.orders} helper="Pesanan yang tercatat di sistem" helperEn="Orders recorded in the system" icon={ShoppingBag} />}
            {canManageCustomers && canReadPlatform && <MetricCard label="Pelanggan" labelEn="Customers" value={metrics.customers} helper="Akun dengan role buyer" helperEn="Accounts with buyer role" icon={Users} />}
            {canReadPlatform && <MetricCard label="Pendapatan bulan ini (IDR)" labelEn="Revenue this month (IDR)" value={metrics.revenue} helper="Pesanan dibayar atau dipenuhi" helperEn="Paid or fulfilled orders" icon={CircleDollarSign} />}
            {canReadPlatform && <MetricCard label="Komisi bulan ini (IDR)" labelEn="Commission this month (IDR)" value={metrics.commission} helper="Snapshot komisi di sub-pesanan" helperEn="Commission snapshots on sub-orders" icon={CircleDollarSign} />}
          </div>

          <div className="mt-7 grid gap-5 xl:grid-cols-[1.3fr_.7fr]">
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm shadow-gray-100/70 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold"><LocaleText id="Langkah berikutnya" en="Next steps" /></h2>
                  <p className="mt-1 text-xs text-gray-500"><LocaleText id="Fondasi operasional yang akan kita aktifkan bertahap." en="Operational foundations to activate in stages." /></p>
                </div>
                <span className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">Roadmap</span>
              </div>
              <div className="mt-5 divide-y divide-gray-100">
                {[
                  ["01", "Katalog & SKU", "Master produk, kategori otomotif, dan kode SKU"],
                  ["02", "Inventaris", "Stok tersedia, stok dipesan, dan mutasi barang"],
                  ["03", "Penjualan & invoice", "Transaksi, pembayaran, dan riwayat pelanggan"],
                  ["04", "Keuangan & laporan", "Arus kas, biaya, dan laporan laba rugi"],
                ].map(([number, title, description]) => (
                  <div key={number} className="flex items-start gap-4 py-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-xs font-bold text-gray-400">{number}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{title}</p>
                      <p className="mt-1 text-xs leading-5 text-gray-500">{description}</p>
                    </div>
                    <span className="mt-1 rounded-full bg-gray-100 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-gray-500">Planned</span>
                  </div>
                ))}
              </div>
            </section>

            {canInviteSellers && <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm shadow-gray-100/70 sm:p-6">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#0099ff]"><Store size={18} /></div>
                <div>
                  <h2 className="text-base font-semibold"><LocaleText id="Partner seller" en="Seller partners" /></h2>
                  <p className="text-xs text-gray-500"><LocaleText id="Undang mitra ke EXGARASI" en="Invite a partner to EXGARASI" /></p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-6 text-gray-500">Buat undangan untuk seller baru. Undangan berlaku selama tujuh hari dan hanya dapat digunakan oleh email yang dituju.</p>
              <SellerInviteForm />
              <div className="mt-5 flex items-center gap-2 border-t border-gray-100 pt-4 text-[11px] text-gray-400">
                <ArrowUpRight size={13} /> Persetujuan seller tetap melalui admin
              </div>
            </section>}
          </div>

          <footer className="mt-8 flex flex-col gap-1 border-t border-gray-200 py-5 text-[11px] text-gray-400 sm:flex-row sm:items-center sm:justify-between">
            <span>EXGARASI Control Center</span>
            <span>Marketplace otomotif untuk enthusiast.</span>
          </footer>
        </div>
      </main>
      </div>
    </>
  );
}

