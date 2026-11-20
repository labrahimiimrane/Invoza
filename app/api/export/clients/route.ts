import { unstable_rethrow } from "next/navigation";
import { listClients } from "@/lib/clients";
import { csvResponse, exportFailedResponse } from "@/lib/csv";
import { clientCsv, exportFilename } from "@/lib/csv-export";
import { todayUTC } from "@/lib/invoice-status";

export async function GET() {
  try {
    const clients = await listClients();
    // Read the clock only after the data read (cacheComponents rule).
    return csvResponse(clientCsv(clients), exportFilename("clients", todayUTC()));
  } catch (error) {
    // Lets the redirects to /login (no session) and /settings (no business) through.
    unstable_rethrow(error);
    console.error("Failed to export clients", error);
    return exportFailedResponse();
  }
}
