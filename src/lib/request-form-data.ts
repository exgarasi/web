export async function readMultipartFormDataWithinLimit(
  request: Request,
  maxBytes: number,
): Promise<FormData> {
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new Error("INVALID_MULTIPART_REQUEST");
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const length = Number(declaredLength);
    if (!Number.isSafeInteger(length) || length < 0) {
      throw new Error("INVALID_MULTIPART_REQUEST");
    }
    if (length > maxBytes) throw new Error("REQUEST_BODY_TOO_LARGE");
  }

  if (!request.body) throw new Error("INVALID_MULTIPART_REQUEST");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error("REQUEST_BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const replayBody = new ArrayBuffer(body.byteLength);
  new Uint8Array(replayBody).set(body);
  const replayRequest = new Request("https://multipart.invalid/", {
    method: "POST",
    headers: { "content-type": contentType },
    body: replayBody,
  });

  try {
    return await replayRequest.formData();
  } catch {
    throw new Error("INVALID_MULTIPART_REQUEST");
  }
}
