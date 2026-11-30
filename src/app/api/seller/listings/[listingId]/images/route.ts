import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { deleteListingImage, uploadListingImage } from "@/lib/listing-image-storage";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FILES = 5;
const MAX_BYTES = 8 * 1024 * 1024;

function detectImage(bytes: Uint8Array): { mime: string; extension: string } | null {
  if(bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return {mime:"image/jpeg",extension:"jpg"};
  if(bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)return {mime:"image/png",extension:"png"};
  if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP")return {mime:"image/webp",extension:"webp"};
  return null;
}

export async function POST(request: Request) {
  const form=await request.formData().catch(()=>null);
  const listingId=String(form?.get("listingId")??"");
  const files=(form?.getAll("images")??[]).filter((item):item is File=>item instanceof File);
  if(!uuid.test(listingId)||files.length<1||files.length>MAX_FILES) {
    return NextResponse.json({error:"Pilih 1–5 foto listing yang valid."},{status:400});
  }
  for(const file of files) if(file.size<=0||file.size>MAX_BYTES) {
    return NextResponse.json({error:"Setiap foto harus berukuran maksimal 8 MB."},{status:400});
  }

  try {
    const listing=await withAuthenticatedDb(async tx=>tx`
      select l.id,l.store_id
      from public.listings l
      join public.stores s on s.id=l.store_id
      where l.id=${listingId}::uuid and l.status='draft'
        and s.status='active'
        and (s.owner_user_id=public.app_current_user_id() or exists(
          select 1 from public.store_members sm where sm.store_id=s.id
            and sm.user_id=public.app_current_user_id()
            and sm.member_role in ('owner','manager','catalog')
        ))
      limit 1
    `);
    if(!listing.length) return NextResponse.json({error:"Listing tidak ditemukan atau akses toko tidak diizinkan."},{status:404});

    const uploaded:{key:string;alt:string;sort:number}[]=[];
    try {
      for(let index=0;index<files.length;index++) {
        const file=files[index];
        const bytes=new Uint8Array(await file.arrayBuffer());
        const detected=detectImage(bytes);
        if(!detected) throw new Error("INVALID_IMAGE_CONTENT");
        const key=`seller-media/${listing[0].store_id}/${crypto.randomUUID()}.${detected.extension}`;
        await uploadListingImage(key,bytes,detected.mime);
        uploaded.push({key,alt:file.name.replace(/[<>]/g,"").slice(0,160)||"Vehicle photo",sort:index});
      }
      await withAuthenticatedDb(async tx=>{
        for(const item of uploaded) {
          await tx`insert into public.listing_images(listing_id,object_key,alt_text,sort_order)
            values(${listingId}::uuid,${item.key},${item.alt},${item.sort})`;
        }
      });
    } catch(error) {
      await Promise.all(uploaded.map(item=>deleteListingImage(item.key).catch(()=>undefined)));
      throw error;
    }
    return NextResponse.json({uploaded:uploaded.length},{status:201});
  } catch(error) {
    const message=error instanceof Error?error.message:"Gagal mengunggah foto listing.";
    const status=message==="UNAUTHENTICATED"?401:message==="INVALID_IMAGE_CONTENT"?400:500;
    return NextResponse.json({error:publicErrorMessage(error, "Gagal mengunggah foto listing.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      INVALID_IMAGE_CONTENT: "File harus berupa gambar JPG, PNG, atau WebP yang valid.",
      LISTING_IMAGE_STORAGE_NOT_CONFIGURED: "Penyimpanan foto listing belum dikonfigurasi.",
    })},{status});
  }
}
