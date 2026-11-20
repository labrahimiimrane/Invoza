import { describe, expect, it } from "vitest";
import { brandingSchema, contrastAgainstWhite } from "@/lib/document-branding";

const input = (extra: Partial<Record<string, string>> = {}) => ({
  accentColor: "",
  documentFont: "SANS",
  logoPosition: "",
  logoSize: "MEDIUM",
  invoiceTitle: "",
  estimateTitle: "",
  ...extra,
});

const errorFor = (extra: Partial<Record<string, string>>) => {
  const parsed = brandingSchema.safeParse(input(extra));
  expect(parsed.success).toBe(false);
  return parsed.error?.issues[0];
};

describe("contrastAgainstWhite", () => {
  it("matches the WCAG extremes", () => {
    expect(contrastAgainstWhite("#000000")).toBeCloseTo(21, 5);
    expect(contrastAgainstWhite("#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("brandingSchema", () => {
  it("stores blank values as null and keeps the defaults", () => {
    expect(brandingSchema.parse(input({ accentColor: "  ", invoiceTitle: " " }))).toEqual({
      accentColor: null,
      documentFont: "SANS",
      logoPosition: null,
      logoSize: "MEDIUM",
      invoiceTitle: null,
      estimateTitle: null,
    });
  });

  it("normalizes the accent to lowercase", () => {
    expect(brandingSchema.parse(input({ accentColor: " #1F4E79 " })).accentColor).toBe("#1f4e79");
  });

  it.each(["1f4e79", "#1f4e7", "#1f4e79a", "#zzzzzz", "red"])("rejects %j as a color", (value) => {
    expect(errorFor({ accentColor: value })).toMatchObject({ path: ["accentColor"], message: "Enter a color like #1f4e79" });
  });

  it("requires 4.5:1 contrast against white", () => {
    expect(brandingSchema.parse(input({ accentColor: "#767676" })).accentColor).toBe("#767676");
    expect(errorFor({ accentColor: "#777777" })).toMatchObject({
      path: ["accentColor"],
      message: "Choose a darker color so it stays readable on white paper",
    });
    expect(errorFor({ accentColor: "#ffd700" })?.path).toEqual(["accentColor"]);
  });

  it("accepts every option value", () => {
    expect(
      brandingSchema.parse(input({ documentFont: "SERIF", logoPosition: "CENTER", logoSize: "LARGE" })),
    ).toMatchObject({ documentFont: "SERIF", logoPosition: "CENTER", logoSize: "LARGE" });
  });

  it.each([
    ["documentFont", "COMIC", "Choose a font"],
    ["logoPosition", "TOP", "Choose a logo position"],
    ["logoSize", "HUGE", "Choose a logo size"],
    ["documentFont", "", "Choose a font"],
  ])("rejects %s %j", (field, value, message) => {
    expect(errorFor({ [field]: value })).toMatchObject({ path: [field], message });
  });

  it("trims titles and limits them to 30 characters on one line", () => {
    expect(brandingSchema.parse(input({ invoiceTitle: " Tax Invoice ", estimateTitle: "Quote" }))).toMatchObject({
      invoiceTitle: "Tax Invoice",
      estimateTitle: "Quote",
    });
    expect(brandingSchema.parse(input({ invoiceTitle: "x".repeat(30) })).invoiceTitle).toHaveLength(30);
    expect(errorFor({ invoiceTitle: "x".repeat(31) })).toMatchObject({
      path: ["invoiceTitle"],
      message: "Invoice title must be 30 characters or fewer",
    });
    expect(errorFor({ estimateTitle: "Price\nQuote" })).toMatchObject({ path: ["estimateTitle"], message: "Use a single line" });
  });
});
