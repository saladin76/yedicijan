/**
 * One set of image-upload rules shared by the browser and `/api/upload`.
 *
 * The upload route previously accepted any file of any size, buffered it whole
 * and base64-encoded it (a ~1.37× blow-up) before handing it to Cloudinary. A
 * large hero photo therefore either timed out or came back as a bare
 * "Internal error" with no indication of what went wrong. Checking the same
 * limits on both sides means the browser can refuse instantly and the server
 * still can't be handed something oversized.
 */

/** Cloudinary's free-tier image cap is 10 MB; stay under it deliberately. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * Raster formats only. SVG is deliberately absent: it is an XML document that can carry script and
 * external references, and no sanitizer is applied to uploads. Nothing in the dashboard upload
 * fields needs SVG (brand logo assets are handled by a separate repository, not these rules).
 */
export const ALLOWED_IMAGE_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
] as const;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Returns an Arabic error message, or `null` when the file is acceptable. */
export function validateImageFile(file: { type?: string; size?: number }): string | null {
  const type = (file.type ?? "").toLowerCase();
  if (!type.startsWith("image/")) {
    return "الملف المختار ليس صورة.";
  }
  if (!(ALLOWED_IMAGE_MIME as readonly string[]).includes(type)) {
    return "صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.";
  }
  const size = file.size ?? 0;
  if (size > MAX_IMAGE_BYTES) {
    return `حجم الصورة ${formatBytes(size)} — الحد الأقصى ${formatBytes(MAX_IMAGE_BYTES)}. اضغط الصورة وحاول مجددًا.`;
  }
  if (size === 0) {
    return "الملف فارغ.";
  }
  return null;
}

/**
 * Identifies a raster image from its leading bytes. Returns null for anything else, including SVG
 * and HTML, whatever the declared MIME type says.
 */
export function sniffImageMime(head: Uint8Array): (typeof ALLOWED_IMAGE_MIME)[number] | null {
  const at = (offset: number, bytes: number[]) => bytes.every((b, i) => head[offset + i] === b);
  const ascii = (offset: number, text: string) => at(offset, [...text].map((c) => c.charCodeAt(0)));
  if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(0, "GIF87a") || ascii(0, "GIF89a")) return "image/gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis"))) return "image/avif";
  return null;
}

/**
 * Server-side check: the declared type and size pass `validateImageFile`, AND the first bytes of the
 * file are the magic number of that same format. Resolves to an Arabic message, or null when fine.
 */
export async function validateImageUpload(file: Blob & { type?: string; size?: number }): Promise<string | null> {
  const basic = validateImageFile(file);
  if (basic) return basic;
  const declared = (file.type ?? "").toLowerCase();
  const sniffed = sniffImageMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!sniffed || sniffed !== declared) {
    return "محتوى الملف لا يطابق صيغة الصورة. استخدم JPG أو PNG أو WEBP.";
  }
  return null;
}
