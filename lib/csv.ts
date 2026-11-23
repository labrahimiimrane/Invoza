// RFC 4180 CSV: comma separator, CRLF line endings (including after the last
// row), and a leading UTF-8 BOM so spreadsheet apps read accented text correctly.

const NEEDS_QUOTES = /[",\r\n]/;
const FORMULA_START = /^[=+\-@\t\r]/;

function escapeCell(value: string): string {
  return NEEDS_QUOTES.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

// User-entered text that starts like a formula gets a leading ' so a spreadsheet
// shows it as text instead of running it. Null becomes an empty cell.
export function safeText(value: string | null): string {
  if (value === null) return "";
  return FORMULA_START.test(value) ? `'${value}` : value;
}

// UTF-8 byte order mark, so spreadsheet apps detect the encoding.
const BOM = "\uFEFF";

export function toCsv(header: string[], rows: string[][]): string {
  const lines = [header, ...rows].map((cells) => cells.map(escapeCell).join(","));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

// A private download: never cached, saved under `filename`.
export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export const EXPORT_ERROR = "Could not export. Please try again.";

export const exportFailedResponse = () =>
  new Response(EXPORT_ERROR, { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
