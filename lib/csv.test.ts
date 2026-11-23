import { describe, expect, it } from "vitest";
import { EXPORT_ERROR, csvResponse, exportFailedResponse, safeText, toCsv } from "@/lib/csv";

const BOM = "\uFEFF";

describe("toCsv", () => {
  it("starts with a BOM and ends every row with CRLF", () => {
    expect(toCsv(["A", "B"], [["1", "2"], ["3", "4"]])).toBe(`${BOM}A,B\r\n1,2\r\n3,4\r\n`);
  });

  it("writes only the header for zero rows", () => {
    expect(toCsv(["A", "B"], [])).toBe(`${BOM}A,B\r\n`);
  });

  it("quotes cells with commas, quotes, CR, or LF and doubles inner quotes", () => {
    const csv = toCsv(["X"], [["a,b"], ['say "hi"'], ["line1\nline2"], ["cr\rhere"], ["plain"]]);
    expect(csv).toBe(`${BOM}X\r\n"a,b"\r\n"say ""hi"""\r\n"line1\nline2"\r\n"cr\rhere"\r\nplain\r\n`);
  });

  it("keeps empty cells", () => {
    expect(toCsv(["A", "B", "C"], [["", "x", ""]])).toBe(`${BOM}A,B,C\r\n,x,\r\n`);
  });
});

describe("safeText", () => {
  it("turns null into an empty cell", () => {
    expect(safeText(null)).toBe("");
  });

  it.each(["=SUM(A1)", "+1", "-2", "@cmd", "\tx", "\rx"])("prefixes formula-like text %j", (value) => {
    expect(safeText(value)).toBe(`'${value}`);
  });

  it("leaves ordinary text alone, including a formula char later on", () => {
    expect(safeText("Acme = Corp")).toBe("Acme = Corp");
    expect(safeText("Zoë Café")).toBe("Zoë Café");
  });
});

describe("csv responses", () => {
  it("sends a private, uncached attachment", async () => {
    const response = csvResponse("x\r\n", "clients-2026-06-15.csv");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="clients-2026-06-15.csv"');
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("x\r\n");
  });

  it("fails with a friendly plain-text 500", async () => {
    const response = exportFailedResponse();
    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe(EXPORT_ERROR);
  });
});
