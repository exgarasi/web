import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isValidCommissionRate } from "@/lib/admin-commission";
import { createAdminRoute } from "@/lib/admin-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createAdminRoute("finance.read", getAdminAccess, async (_request, access) => {
  if (!access.roles.some((role) => role === "admin" || role === "super_admin")) return NextResponse.json({ error: "Database saat ini membatasi pembacaan aturan komisi kepada Admin dan Super Admin." }, { status: 403 });
  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const [rules, sellers, categories] = await Promise.all([
        tx`select cr.id, cr.store_type::text, cr.category_id, c.name as category_name, cr.rate_bps, cr.fixed_fee_amount, cr.effective_from, cr.effective_until, cr.is_active
           from public.commission_rules cr left join public.categories c on c.id=cr.category_id
           order by cr.effective_from desc limit 300`,
        tx`select s.id, s.name, s.commission_rate_bps from public.stores s where s.store_type='partner' order by s.name limit 500`,
        tx`select id, name from public.categories where vertical='automotive' order by sort_order, name limit 300`,
      ]);
      return { rules, sellers, categories };
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "UNAUTHENTICATED" ? "Silakan masuk kembali." : "Gagal memuat konfigurasi komisi." }, { status: message === "UNAUTHENTICATED" ? 401 : 500 });
  }
});

export const POST = createAdminRoute("commission.manage", getAdminAccess, async (request, access) => {
  if (!access.roles.some((role) => role === "admin" || role === "super_admin")) {
    return NextResponse.json({ error: "Perubahan komisi hanya tersedia untuk Admin dan Super Admin." }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const targetId = typeof body?.targetId === "string" ? body.targetId : "";
  const rateBps = body?.rateBps;
  const requestedScope = body?.scope;
  const scope = requestedScope as "seller" | "category" | "global";
  const fixedFee = body?.fixedFee === undefined || body.fixedFee === "" ? 0 : Number(body.fixedFee);
  if (!body || !["seller", "category", "global"].includes(String(requestedScope)) || !isValidCommissionRate(rateBps)
    || !Number.isSafeInteger(fixedFee) || fixedFee < 0 || fixedFee > 100_000_000
    || (scope !== "global" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId))) {
    return NextResponse.json({ error: "Cakupan, target, tarif, atau biaya tetap tidak valid." }, { status: 400 });
  }
  const validatedRateBps = rateBps as number;
  if (scope === "seller" && fixedFee !== 0) return NextResponse.json({ error: "Tarif khusus seller hanya mendukung persentase pada schema saat ini." }, { status: 400 });

  try {
    const saved = await withAuthenticatedDb(async (tx) => {
      const key = `admin-commission:${scope}:${scope === "global" ? "partner" : targetId}`;
      await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      if (scope === "seller") {
        const sellers = await tx`select id, commission_rate_bps from public.stores where id=${targetId}::uuid and store_type='partner' for update`;
        if (!sellers.length) throw new Error("SELLER_NOT_FOUND");
        const previous = sellers[0].commission_rate_bps === null ? null : Number(sellers[0].commission_rate_bps);
        await tx`update public.stores set commission_rate_bps=${validatedRateBps}, updated_at=now() where id=${targetId}::uuid`;
        await tx`insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
          values(public.app_current_user_id(),'admin.commission_changed','store',${targetId}::uuid,
          jsonb_build_object('scope','seller','previous_rate_bps',${previous},'rate_bps',${validatedRateBps},'fixed_fee_amount',${fixedFee},'effective_from',now()))`;
        return { scope, targetId, previousRateBps: previous, rateBps: validatedRateBps, effectiveFrom: new Date().toISOString() };
      }

      const categoryId = scope === "category" ? targetId : null;
      if (categoryId) {
        const categories = await tx`select id from public.categories where id=${categoryId}::uuid and vertical='automotive'`;
        if (!categories.length) throw new Error("CATEGORY_NOT_FOUND");
      }
      const previousRules = await tx`select id,rate_bps,fixed_fee_amount from public.commission_rules
        where store_type='partner' and is_active=true and effective_from<=now()
          and (effective_until is null or effective_until>now())
          and category_id is not distinct from ${categoryId}::uuid
        order by effective_from desc for update`;
      await tx`update public.commission_rules set effective_until=now(), is_active=false
        where store_type='partner' and is_active=true and (effective_until is null or effective_until>now())
          and category_id is not distinct from ${categoryId}::uuid`;
      const rows = await tx`insert into public.commission_rules(store_type,category_id,rate_bps,fixed_fee_amount,effective_from,is_active)
        values('partner',${categoryId}::uuid,${validatedRateBps},${fixedFee}::bigint,now(),true)
        returning id,effective_from`;
      await tx`insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
        values(public.app_current_user_id(),'admin.commission_changed','commission_rule',${rows[0].id}::uuid,
        jsonb_build_object('scope',${scope},'category_id',${categoryId}::uuid,'previous_rules',${JSON.stringify(previousRules.map((rule) => ({ id: rule.id, rate_bps: Number(rule.rate_bps), fixed_fee_amount: Number(rule.fixed_fee_amount) })))}::jsonb,'rate_bps',${validatedRateBps},'fixed_fee_amount',${fixedFee},'effective_from',${rows[0].effective_from}))`;
      return { scope, targetId: categoryId, rateBps: validatedRateBps, fixedFee, effectiveFrom: rows[0].effective_from };
    });
    return NextResponse.json({ commission: saved }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const known: Record<string, string> = { SELLER_NOT_FOUND: "Seller tidak ditemukan.", CATEGORY_NOT_FOUND: "Kategori tidak ditemukan." };
    return NextResponse.json({ error: known[message] ?? (message === "UNAUTHENTICATED" ? "Silakan masuk kembali." : "Perubahan komisi gagal disimpan.") }, { status: message === "SELLER_NOT_FOUND" || message === "CATEGORY_NOT_FOUND" ? 404 : message === "UNAUTHENTICATED" ? 401 : 500 });
  }
});
