// Pure logo validation, shared by the upload action and the settings form.
export const LOGO_MAX_BYTES = 512 * 1024;

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type LogoType = (typeof LOGO_TYPES)[number];

export const LOGO_ERRORS = {
  missing: "Choose an image to upload",
  tooLarge: "Logo must be 512 KB or smaller",
  badType: "Logo must be a PNG, JPEG or WebP image",
} as const;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((byte, i) => bytes[offset + i] === byte);

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

// The type comes from the file's own bytes; the browser's MIME type and the file
// name are untrusted and never consulted.
export function detectLogoType(bytes: Uint8Array): LogoType | null {
  if (startsWith(bytes, PNG)) return "image/png";
  if (startsWith(bytes, JPEG)) return "image/jpeg";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return "image/webp";
  return null;
}

export function validateLogo(bytes: Uint8Array): { ok: true; type: LogoType } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: LOGO_ERRORS.missing };
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, error: LOGO_ERRORS.tooLarge };
  const type = detectLogoType(bytes);
  return type ? { ok: true, type } : { ok: false, error: LOGO_ERRORS.badType };
}

// The v parameter only busts caches when the logo changes; the route ignores it.
export const logoUrl = (updatedAt: Date | null): string | null =>
  updatedAt ? `/api/logo?v=${updatedAt.getTime()}` : null;
