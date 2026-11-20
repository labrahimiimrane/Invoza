import { describe, expect, it } from "vitest";
import { LOGO_ERRORS, LOGO_MAX_BYTES, detectLogoType, logoUrl, validateLogo } from "@/lib/logo";

const bytes = (...values: number[]) => new Uint8Array(values);
const withSize = (head: number[], size: number) => {
  const buffer = new Uint8Array(size);
  buffer.set(head);
  return buffer;
};

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50];
const ascii = (text: string) => [...new TextEncoder().encode(text)];

describe("detectLogoType", () => {
  it.each([
    ["image/png", PNG],
    ["image/jpeg", JPEG],
    ["image/webp", WEBP],
  ])("detects %s from its signature", (type, head) => {
    expect(detectLogoType(bytes(...head))).toBe(type);
  });

  it.each([
    ["GIF", ascii("GIF89a....")],
    ["SVG", ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ["PDF", ascii("%PDF-1.7\n")],
    ["RIFF that is not WebP", [...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVE")]],
    ["random bytes", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  ])("rejects %s", (_name, head) => {
    expect(detectLogoType(bytes(...head))).toBeNull();
  });

  it.each([
    ["a truncated PNG signature", PNG.slice(0, 7)],
    ["a truncated JPEG signature", JPEG.slice(0, 2)],
    ["a truncated WebP header", WEBP.slice(0, 11)],
    ["an empty buffer", []],
  ])("rejects %s", (_name, head) => {
    expect(detectLogoType(bytes(...head))).toBeNull();
  });
});

describe("validateLogo", () => {
  it("rejects an empty file", () => {
    expect(validateLogo(bytes())).toEqual({ ok: false, error: LOGO_ERRORS.missing });
  });

  it("accepts a file of exactly the size limit", () => {
    expect(validateLogo(withSize(PNG, LOGO_MAX_BYTES))).toEqual({ ok: true, type: "image/png" });
  });

  it("rejects a file one byte over the limit", () => {
    expect(validateLogo(withSize(PNG, LOGO_MAX_BYTES + 1))).toEqual({ ok: false, error: LOGO_ERRORS.tooLarge });
  });

  it("rejects an unsupported type", () => {
    expect(validateLogo(bytes(...ascii("<svg></svg>")))).toEqual({ ok: false, error: LOGO_ERRORS.badType });
  });

  it("returns the detected type", () => {
    expect(validateLogo(bytes(...WEBP))).toEqual({ ok: true, type: "image/webp" });
  });
});

describe("logoUrl", () => {
  it("is null without a logo", () => {
    expect(logoUrl(null)).toBeNull();
  });

  it("versions the URL with the update time", () => {
    expect(logoUrl(new Date(1_700_000_000_000))).toBe("/api/logo?v=1700000000000");
  });
});
