export type SupportedImage = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
};

const MAX_IMAGE_DIMENSION = 8_000;
const MAX_IMAGE_PIXELS = 16_000_000;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let value = "";
  for (let index = start; index < start + length; index++) value += String.fromCharCode(bytes[index]);
  return value;
}

function uint16be(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function uint16le(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function uint24le(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function uint32le(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] * 0x1000000);
}

function uint32be(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] * 0x1000000) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
}

function dimensionsAreSafe(width: number, height: number): boolean {
  return Number.isSafeInteger(width)
    && Number.isSafeInteger(height)
    && width > 0
    && height > 0
    && width <= MAX_IMAGE_DIMENSION
    && height <= MAX_IMAGE_DIMENSION
    && width * height <= MAX_IMAGE_PIXELS;
}

function inspectPng(bytes: Uint8Array): SupportedImage | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 33 || signature.some((byte, index) => bytes[index] !== byte)) return null;
  if (uint32be(bytes, 8) !== 13 || ascii(bytes, 12, 4) !== "IHDR") return null;

  const width = uint32be(bytes, 16);
  const height = uint32be(bytes, 20);
  return dimensionsAreSafe(width, height) ? { mime: "image/png", extension: "png", width, height } : null;
}

function isJpegStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function inspectJpeg(bytes: Uint8Array): SupportedImage | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8
    || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;

  let offset = 2;
  while (offset < bytes.length - 2) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) return null;

    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;

    const segmentLength = uint16be(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    if (isJpegStartOfFrame(marker)) {
      if (segmentLength < 8) return null;
      const height = uint16be(bytes, offset + 3);
      const width = uint16be(bytes, offset + 5);
      return dimensionsAreSafe(width, height) ? { mime: "image/jpeg", extension: "jpg", width, height } : null;
    }

    offset += segmentLength;
  }
  return null;
}

function inspectWebp(bytes: Uint8Array): SupportedImage | null {
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null;
  const fileLength = uint32le(bytes, 4);
  if (fileLength + 8 !== bytes.length) return null;

  const chunk = ascii(bytes, 12, 4);
  const chunkLength = uint32le(bytes, 16);
  if (20 + chunkLength > bytes.length) return null;

  let width: number;
  let height: number;
  if (chunk === "VP8X") {
    if (chunkLength < 10) return null;
    width = uint24le(bytes, 24) + 1;
    height = uint24le(bytes, 27) + 1;
  } else if (chunk === "VP8 ") {
    if (chunkLength < 10 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    width = uint16le(bytes, 26) & 0x3fff;
    height = uint16le(bytes, 28) & 0x3fff;
  } else if (chunk === "VP8L") {
    if (chunkLength < 5 || bytes[20] !== 0x2f) return null;
    width = 1 + bytes[21] + ((bytes[22] & 0x3f) << 8);
    height = 1 + ((bytes[22] >> 6) & 0x03) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10);
  } else {
    return null;
  }

  return dimensionsAreSafe(width, height) ? { mime: "image/webp", extension: "webp", width, height } : null;
}

/** Reads image dimensions from bounded file headers; it does not decode image pixels. */
export function inspectImageHeader(bytes: Uint8Array): SupportedImage | null {
  return inspectPng(bytes) ?? inspectJpeg(bytes) ?? inspectWebp(bytes);
}

