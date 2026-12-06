import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { deleteListingImage, uploadListingImage } from "@/lib/listing-image-storage";
import { publicErrorMessage } from "@/lib/public-error";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import { inspectImageHeader } from "@/lib/image-header";
import { listingImageSortOrders } from "@/lib/listing-image-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MAX_REQUEST_OVERHEAD = 128 * 1024;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await readMultipartFormDataWithinLimit(request, MAX_TOTAL_BYTES + MAX_REQUEST_OVERHEAD);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "REQUEST_BODY_TOO_LARGE";
    return NextResponse.json(
      { error: tooLarge ? "Total ukuran foto maksimal 20 MB per unggahan." : "Format unggahan tidak valid." },
      { status: tooLarge ? 413 : 400 },
    );
  }

  const listingId = String(form.get("listingId") ?? "");

  const files = (form.getAll("images") ?? []).filter((item): item is File => item instanceof File);

  if (!uuid.test(listingId) || files.length < 1 || files.length > MAX_FILES) {
    return NextResponse.json({ error: "Pilih 1–5 foto listing yang valid." }, { status: 400 });
  }

  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (files.some((file) => file.size <= 0 || file.size > MAX_FILE_BYTES)) {
    return NextResponse.json(
      { error: "Setiap foto harus berukuran maksimal 8 MB." },
      { status: 413 },
    );
  }
  if (totalBytes > MAX_TOTAL_BYTES) {
    return NextResponse.json(
      { error: "Total ukuran foto maksimal 20 MB per unggahan." },
      { status: 413 },
    );
  }

  try {
    const listing = await withAuthenticatedDb(async (tx) => tx`
      select l.id, l.store_id, l.status::text as status,
        (select count(*)::int from public.listing_images li where li.listing_id=l.id) as image_count
      from public.listings l
      join public.stores s on s.id = l.store_id
      where l.id = ${listingId}::uuid
        and l.status <> 'archived'
        and s.status = 'active'
        and (
          s.owner_user_id = public.app_current_user_id()
          or exists (
            select 1
            from public.store_members sm
            where sm.store_id = s.id
              and sm.user_id = public.app_current_user_id()
              and sm.member_role in ('owner', 'manager', 'catalog')
          )
        )
      limit 1
    `);

    if (!listing.length) {
      return NextResponse.json(
        { error: "Listing tidak ditemukan atau akses toko tidak diizinkan." },
        { status: 404 },
      );
    }
    if (Number(listing[0].image_count) + files.length > MAX_FILES) {
      return NextResponse.json({ error: `Galeri maksimal ${MAX_FILES} foto. Hapus atau ganti foto lama sebelum menambah lagi.` }, { status: 409 });
    }

    const uploaded: Array<{ key: string; alt: string }> = [];
    try {
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const bytes = new Uint8Array(await file.arrayBuffer());
        const detected = inspectImageHeader(bytes);
        if (!detected) throw new Error("INVALID_IMAGE_CONTENT");

        const key = `seller-media/${listing[0].store_id}/${crypto.randomUUID()}.${detected.extension}`;
        await uploadListingImage(key, bytes, detected.mime);
        uploaded.push({
          key,
          alt: file.name.replace(/[<>]/g, "").slice(0, 160) || "Vehicle photo",
        });
      }

      await withAuthenticatedDb(async (tx) => {
        const locked = await tx`
          select l.id from public.listings l
          join public.stores s on s.id=l.store_id
          where l.id=${listingId}::uuid and l.store_id=${listing[0].store_id}::uuid
            and l.status <> 'archived' and s.status='active'
            and (s.owner_user_id=public.app_current_user_id() or exists (
              select 1 from public.store_members sm where sm.store_id=s.id
                and sm.user_id=public.app_current_user_id() and sm.member_role in ('owner','manager','catalog')
            ))
          for update of l
        `;
        if (!locked.length) throw new Error("LISTING_NOT_FOUND");
        const countRows = await tx`select count(*)::int as count from public.listing_images where listing_id=${listingId}::uuid`;
        const sortOrders = listingImageSortOrders(Number(countRows[0]?.count ?? 0), uploaded.length);
        if (!sortOrders) throw new Error("TOO_MANY_LISTING_IMAGES");
        for (const [index, item] of uploaded.entries()) {
          await tx`
            insert into public.listing_images (listing_id, object_key, alt_text, sort_order)
            values (${listingId}::uuid, ${item.key}, ${item.alt}, ${sortOrders[index]})
          `;
        }
      });
    } catch (error) {
      await Promise.all(uploaded.map((item) => deleteListingImage(item.key).catch(() => undefined)));
      throw error;
    }

    return NextResponse.json({ uploaded: uploaded.length }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengunggah foto listing.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "INVALID_IMAGE_CONTENT" ? 400
      : message === "TOO_MANY_LISTING_IMAGES" ? 409
      : message === "LISTING_NOT_FOUND" ? 404
      : 500;
    return NextResponse.json({
      error: publicErrorMessage(error, "Gagal mengunggah foto listing.", {
        UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
        TOO_MANY_LISTING_IMAGES: `Galeri maksimal ${MAX_FILES} foto. Hapus foto lama sebelum menambah lagi.`,
        LISTING_NOT_FOUND: "Listing tidak ditemukan atau akses toko tidak diizinkan.",
        INVALID_IMAGE_CONTENT: "Gambar harus berupa JPG, PNG, atau WebP valid, maksimal 8.000 piksel per sisi dan 16 megapiksel.",
        LISTING_IMAGE_STORAGE_NOT_CONFIGURED: "Penyimpanan foto listing belum dikonfigurasi.",
      }),
    }, { status });
  }
}

