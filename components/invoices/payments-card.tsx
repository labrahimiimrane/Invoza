import { deletePayment, recordPayment } from "@/app/(app)/invoices/payment-actions";
import { DeletePaymentButton } from "@/components/invoices/delete-payment-button";
import { RecordPaymentForm } from "@/components/invoices/record-payment-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { InvoiceDetail } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import { PAYMENT_CANCELLED_ERROR, PAYMENT_DRAFT_ERROR, paymentMethodLabel } from "@/lib/payment-fields";
import { formatDate } from "@/lib/utils";

type Props = {
  invoice: Pick<InvoiceDetail, "id" | "status" | "currency" | "total" | "paid" | "balance" | "payments">;
  // Today's date (YYYY-MM-DD, UTC), the record form's default payment date.
  today: string;
};

export function PaymentsCard({ invoice, today }: Props) {
  const money = (amount: string) => formatMoney(amount, invoice.currency);
  // balance is a 2-decimal string that the payment rules keep at 0 or above.
  const paidInFull = invoice.balance === "0.00" || invoice.balance.startsWith("-");

  return (
    <Card className="print:hidden">
      <CardHeader>
        <CardTitle>Payments</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-foreground">Total</dt>
            <dd className="text-lg font-semibold tabular-nums">{money(invoice.total)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Paid</dt>
            <dd className="text-lg font-semibold tabular-nums">{money(invoice.paid)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Balance due</dt>
            <dd className="text-lg font-semibold tabular-nums">{money(invoice.balance)}</dd>
          </div>
        </dl>

        {invoice.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Date</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="px-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="px-4 whitespace-nowrap">{formatDate(payment.paymentDate)}</TableCell>
                    <TableCell className="whitespace-nowrap">{paymentMethodLabel(payment.method)}</TableCell>
                    <TableCell className="max-w-40 whitespace-normal break-words">{payment.reference ?? "—"}</TableCell>
                    <TableCell className="max-w-64 whitespace-pre-line break-words">{payment.notes ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">{money(payment.amount)}</TableCell>
                    <TableCell className="px-4 text-right">
                      <DeletePaymentButton
                        action={deletePayment.bind(null, invoice.id, payment.id)}
                        summary={`${money(payment.amount)} payment from ${formatDate(payment.paymentDate)}`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {invoice.status === "DRAFT" ? (
          <p className="text-sm text-muted-foreground">{PAYMENT_DRAFT_ERROR}</p>
        ) : invoice.status === "CANCELLED" ? (
          <p className="text-sm text-muted-foreground">{PAYMENT_CANCELLED_ERROR}</p>
        ) : paidInFull ? (
          <p className="text-sm font-medium">Paid in full.</p>
        ) : (
          <RecordPaymentForm
            action={recordPayment.bind(null, invoice.id)}
            balanceLabel={money(invoice.balance)}
            today={today}
          />
        )}
      </CardContent>
    </Card>
  );
}
