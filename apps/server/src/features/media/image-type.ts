export type ImageType = { extension: "png" | "jpg" | "webp"; mime: string };

/**
 * Finds the type of an image from its first bytes.
 * The server does not trust the type that the browser sends.
 * SVG is not accepted, because an SVG file can contain a script.
 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { extension: "png", mime: "image/png" };
  }
  if (startsWith([0xff, 0xd8, 0xff])) {
    return { extension: "jpg", mime: "image/jpeg" };
  }
  // "RIFF", then four bytes of length, then "WEBP".
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return { extension: "webp", mime: "image/webp" };
  }
  return null;
}

export type FileType = {
  extension: "png" | "jpg" | "webp" | "pdf" | "gif" | "tif" | "avif" | "heic";
  mime: string;
};

/**
 * Finds the type of a file that a member can add: a PDF document or a picture.
 * HEIC is the type of most iPhone photos. `openImage` reads the pictures.
 */
export function detectFileType(bytes: Uint8Array): FileType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

  // "%PDF-"
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { extension: "pdf", mime: "application/pdf" };
  }
  if (text(0, 6) === "GIF87a" || text(0, 6) === "GIF89a") {
    return { extension: "gif", mime: "image/gif" };
  }
  // The two byte orders of TIFF: "II*" and "MM", then the number 42.
  if (startsWith([0x49, 0x49, 0x2a, 0x00]) || startsWith([0x4d, 0x4d, 0x00, 0x2a])) {
    return { extension: "tif", mime: "image/tiff" };
  }
  // An AVIF file and a HEIC file start with a box that names the brands of the file.
  if (text(4, 8) === "ftyp") {
    const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
    const brands = text(8, Math.min(Math.max(size, 12), 64, bytes.length));
    if (/^avi[fs]/.test(brands) || /^.{8}(?:.{4})*avi[fs]/s.test(brands)) {
      return { extension: "avif", mime: "image/avif" };
    }
    if (/^(?:.{8})?(?:.{4})*(?:hei[cxms]|hev[cmsx]|mif1|msf1)/s.test(brands)) {
      return { extension: "heic", mime: "image/heic" };
    }
    return null;
  }
  return detectImageType(bytes);
}
