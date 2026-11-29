import "server-only";

import { getCloudflareContext } from "@opennextjs/cloudflare";

type R2BucketLike = {
  put(key: string, value: ArrayBuffer | ArrayBufferView | ReadableStream | string | Blob, options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }): Promise<unknown>;
  delete(key: string): Promise<unknown>;
};

function getMediaBucket() {
  const { env } = getCloudflareContext();
  const runtime = env as unknown as Record<string, unknown>;
  const bucket = runtime.EXGARASI_MEDIA as R2BucketLike | undefined;
  if (!bucket) throw new Error("LISTING_IMAGE_STORAGE_NOT_CONFIGURED");
  return bucket;
}

export async function uploadListingImage(objectKey: string, bytes: Uint8Array, mimeType: string) {
  const bucket = getMediaBucket();
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  await bucket.put(objectKey, body, {
    httpMetadata: {
      contentType: mimeType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });
}

export async function deleteListingImage(objectKey: string) {
  await getMediaBucket().delete(objectKey);
}
