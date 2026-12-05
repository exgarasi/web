import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { deleteListingImage, uploadListingImage } from "@/lib/listing-image-storage";
import { inspectImageHeader } from "@/lib/image-header";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import { publicErrorMessage } from "@/lib/public-error";
import { parseSellerStoreDescription } from "@/lib/seller-store-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 128 * 1024;

function validWhatsAppNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  return /^[+]?[-\d\s().]+$/.test(value) && digits.length >= 8 && digits.length <= 15;
}

async function findManageableStore(storeId: string) {
  const stores = await withAuthenticatedDb((tx) => tx`
    select s.id, s.logo_object_key, s.description
    from public.stores s
    where s.id=${storeId}::uuid
      and (
        s.owner_user_id=public.app_current_user_id()
        or exists(
          select 1 from public.store_members sm
          where sm.store_id=s.id and sm.user_id=public.app_current_user_id()
            and sm.member_role in ('owner','manager')
        )
      )
    limit 1
  `);
  return stores[0] ?? null;
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await readMultipartFormDataWithinLimit(request, MAX_REQUEST_BYTES);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "REQUEST_BODY_TOO_LARGE";
    return NextResponse.json({ error: tooLarge ? "Ukuran foto maksimal 5 MB." : "Format permintaan tidak valid." }, { status: tooLarge ? 413 : 400 });
  }

  const storeId = String(form.get("storeId") ?? "").trim();
  const descriptionSubmitted = form.has("description");
  const parsedDescription = descriptionSubmitted ? parseSellerStoreDescription(form.get("description")) : null;
  const phone = String(form.get("supportPhone") ?? "").trim();
  const photoValue = form.get("photo");
  const photo = photoValue instanceof File && photoValue.size > 0 ? photoValue : null;

  if (!UUID.test(storeId)) return NextResponse.json({ error: "Toko tidak valid." }, { status: 400 });
  if (parsedDescription && !parsedDescription.ok) {
    return NextResponse.json({ error: "Deskripsi toko maksimal 2.000 karakter." }, { status: 400 });
  }
  if (phone && !validWhatsAppNumber(phone)) {
    return NextResponse.json({ error: "Masukkan nomor WhatsApp dengan 8–15 digit." }, { status: 400 });
  }
  if (photoValue && !(photoValue instanceof File)) return NextResponse.json({ error: "Foto profil tidak valid." }, { status: 400 });
  if (photo && photo.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "Ukuran foto maksimal 5 MB." }, { status: 413 });

  let uploadedKey: string | null = null;
  try {
    const currentStore = await findManageableStore(storeId);
    if (!currentStore) throw new Error("STORE_PROFILE_FORBIDDEN");
    const nextDescription = parsedDescription?.ok ? parsedDescription.value : currentStore.description;

    if (photo) {
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const detected = inspectImageHeader(bytes);
      if (!detected) throw new Error("INVALID_PROFILE_PHOTO");
      uploadedKey = `seller-media/${storeId}/profile/${crypto.randomUUID()}.${detected.extension}`;
      await uploadListingImage(uploadedKey, bytes, detected.mime);
    }

    const updated = await withAuthenticatedDb(async (tx) => {
      const rows = uploadedKey
        ? await tx`
            update public.stores s
            set description=${nextDescription}, support_phone=${phone || null}, logo_object_key=${uploadedKey}
            where s.id=${storeId}::uuid
              and (
                s.owner_user_id=public.app_current_user_id()
                or exists(
                  select 1 from public.store_members sm
                  where sm.store_id=s.id and sm.user_id=public.app_current_user_id()
                    and sm.member_role in ('owner','manager')
                )
              )
            returning s.id
          `
        : await tx`
            update public.stores s
            set description=${nextDescription}, support_phone=${phone || null}
            where s.id=${storeId}::uuid
              and (
                s.owner_user_id=public.app_current_user_id()
                or exists(
                  select 1 from public.store_members sm
                  where sm.store_id=s.id and sm.user_id=public.app_current_user_id()
                    and sm.member_role in ('owner','manager')
                )
              )
            returning s.id
          `;
      if (!rows.length) throw new Error("STORE_PROFILE_FORBIDDEN");
      return rows[0];
    });

    const oldKey = currentStore.logo_object_key ? String(currentStore.logo_object_key) : null;
    if (uploadedKey && oldKey?.startsWith(`seller-media/${storeId}/profile/`) && oldKey !== uploadedKey) {
      await deleteListingImage(oldKey).catch(() => undefined);
    }
    return NextResponse.json({ storeId: updated.id, updated: true });
  } catch (error) {
    if (uploadedKey) await deleteListingImage(uploadedKey).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Gagal memperbarui profil toko.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "STORE_PROFILE_FORBIDDEN" ? 403
      : message === "INVALID_PROFILE_PHOTO" ? 400
      : message === "LISTING_IMAGE_STORAGE_NOT_CONFIGURED" ? 503
      : 500;
    return NextResponse.json({
      error: publicErrorMessage(error, "Gagal memperbarui profil toko.", {
        UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
        STORE_PROFILE_FORBIDDEN: "Anda tidak memiliki akses untuk mengubah profil toko ini.",
        INVALID_PROFILE_PHOTO: "Foto harus berupa JPG, PNG, atau WebP yang valid dengan dimensi aman.",
        LISTING_IMAGE_STORAGE_NOT_CONFIGURED: "Penyimpanan foto belum dikonfigurasi.",
      }),
    }, { status });
  }
}

