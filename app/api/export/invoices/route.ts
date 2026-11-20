import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { csvResponse, exportFailedResponse } from "@/lib/csv";
import { exportFilename, invoiceCsv } from "@/lib/csv-export";
import { filterByStatus, parseInvoiceFilters, type SearchParams } from "@/lib/invoice-filters";
import { todayUTC } from "@/lib/invoice-status";
import { listInvoicesForExport } from "@/lib/invoices";

// The same filters as the Invoices page, so the file matches the list shown.
export async function GET(request: NextRequest) {
  try {
    const params: SearchParams = Object.fromEntries(request.nextUrl.searchParams);
    const filters = parseInvoiceFilters(params);
    const rows = await listInvoicesForExport(filters);
    // Read the clock only after the data read (cacheComponents rule).
    const today = todayUTC();
    const invoices = filterByStatus(rows, filters.status, today);
    return csvResponse(invoiceCsv(invoices, today), exportFilename("invoices", today));
  } catch (error) {
    // Lets the redirects to /login (no session) and /settings (no business) through.
    unstable_rethrow(error);
    console.error("Failed to export invoices", error);
    return exportFailedResponse();
  }
}
