import "server-only";

import { getCloudflareContext } from "@opennextjs/cloudflare";

function getStorageConfig() {
  const { env } = getCloudflareContext();
  const runtime = env as unknown as Record<string, string | undefined>;
  const read = (key: string) => process.env[key]?.trim() || runtime[key]?.trim() || "";
  const url = (read("SUPABASE_URL") || read("NEXT_PUBLIC_SUPABASE_URL") || "https://yttwrhnbbbcnbvvkukdz.supabase.co").replace(/\/$/, "");
  const key = read("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("LISTING_IMAGE_STORAGE_NOT_CONFIGURED");
  return { url, key };
}

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

export async function uploadListingImage(objectKey: string, bytes: Uint8Array, mimeType: string) {
  const {url,key}=getStorageConfig();
  const body=new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  const response=await fetch(`${url}/storage/v1/object/listing-images/${encodeKey(objectKey)}`,{
    method:"POST",
    headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":mimeType,"x-upsert":"false","Cache-Control":"public, max-age=31536000, immutable"},
    body,
  });
  if(!response.ok) {
    const detail=await response.text();
    console.error("[listing-image] upload failed",response.status,detail.slice(0,300));
    throw new Error("LISTING_IMAGE_UPLOAD_FAILED");
  }
  return `${url}/storage/v1/object/public/listing-images/${encodeKey(objectKey)}`;
}

export async function deleteListingImage(objectKey: string) {
  const {url,key}=getStorageConfig();
  await fetch(`${url}/storage/v1/object/listing-images`,{
    method:"DELETE",
    headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
    body:JSON.stringify({prefixes:[objectKey]}),
  });
}
