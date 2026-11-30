import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { getAdminAccess } from "@/lib/admin-permissions";
import { createAdminRoute } from "@/lib/admin-route";
import { sendSellerInvitationEmail } from "@/lib/auth";
import { resolveSellerInvitationBaseUrl } from "@/lib/seller-invitation-url";

export const runtime = "nodejs";

export const POST = createAdminRoute("sellers.invite", getAdminAccess, async (request) => {

  const body = await request.json().catch(() => null) as { email?: string } | null;
  const email = body?.email?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: "A valid seller email is required." }, { status: 400 });

  const invitationBaseUrl = resolveSellerInvitationBaseUrl(request.url);
  if (!invitationBaseUrl) {
    console.error("[seller-invitation] Request origin rejected by host allowlist.");
    return NextResponse.json({ error: "Alamat aplikasi tidak valid untuk membuat undangan." }, { status: 400 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const roles = await tx`select role from public.user_roles where user_id = public.app_current_user_id() and role in ('admin','super_admin')`;
      if (!roles.length) throw new Error("FORBIDDEN");
      await tx`select pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
      const rawToken = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      const rows = await tx`
        insert into public.seller_invitations(email,invited_by,token_hash,expires_at)
        values(${email},public.app_current_user_id(),${tokenHash},now()+interval '7 days')
        returning id,expires_at
      `;
      return { invitationId: String(rows[0].id), expiresAt: String(rows[0].expires_at), rawToken };
    });
    const acceptUrl = new URL("/seller/accept-invitation", invitationBaseUrl);
    acceptUrl.searchParams.set("token", result.rawToken);

    try {
      await sendSellerInvitationEmail(email, acceptUrl.toString(), result.expiresAt);
    } catch (emailError) {
      await withAuthenticatedDb(async (tx) => {
        await tx`update public.seller_invitations set status='revoked' where id=${result.invitationId}::uuid and status='pending'`;
      }).catch((revokeError) => {
        console.error("[seller-invitation] Failed to revoke invitation after email failure.", revokeError);
      });
      console.error("[seller-invitation] Invitation email delivery failed.", emailError);
      return NextResponse.json({ error: "Undangan belum terkirim. Undangan dibatalkan; periksa konfigurasi Resend/Brevo dan coba lagi." }, { status: 502 });
    }

    // Only retire previous pending invitations after the new invitation email
    // has been accepted by a provider. A delivery failure must not invalidate
    // a previously working link.
    await withAuthenticatedDb(async (tx) => {
      await tx`update public.seller_invitations set status='revoked' where lower(email)=${email} and status='pending' and id <> ${result.invitationId}::uuid`;
    }).catch((error) => {
      // The new link has been sent; retain it and report the revocation failure.
      console.error("[seller-invitation] Previous invitation cleanup failed.", error);
    });

    return NextResponse.json({ invitationId: result.invitationId, email, expiresAt: result.expiresAt, acceptUrl: acceptUrl.toString(), delivery: "accepted" }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invitation failed.";
    const status = message === "FORBIDDEN" ? 403 : message === "UNAUTHENTICATED" ? 401 : 500;
    const publicMessage = message === "FORBIDDEN" ? "Forbidden."
      : message === "UNAUTHENTICATED" ? "Silakan masuk terlebih dahulu."
      : "Undangan seller gagal diproses.";
    return NextResponse.json({ error: publicMessage }, { status });
  }
});
