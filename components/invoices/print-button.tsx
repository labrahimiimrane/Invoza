"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

// Opens the browser print dialog; "Save as PDF" there gives the PDF. The print
// styles (print: utilities and @page in globals.css) leave only the invoice.
export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <PrinterIcon />
      Print / Save as PDF
    </Button>
  );
}
