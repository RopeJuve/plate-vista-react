import { TotalLine } from "../../Components/rail";
import type { RefundReceipt } from "../../shared/api/payments";
import { formatReceiptDateTime, refundMethodLabel } from "./receipt";
import { ReceiptField, ReceiptFields } from "./ReceiptFields";
import ReceiptPositions from "./ReceiptPositions";
import ReceiptSignatureBlock from "./ReceiptSignatureBlock";
import ReceiptVatTotals from "./ReceiptVatTotals";
import RestaurantHeader from "./RestaurantHeader";

/** The receipt of money that was given back: what for, how much, and which receipt it takes back. */
const RefundReceiptView = ({ receipt, notice }: { receipt: RefundReceipt; notice: string | null }) => (
  <article className="space-y-5 text-left">
    <RestaurantHeader restaurant={receipt.restaurant} />
    <div className="perf" />
    <section aria-labelledby="receipt-title" className="space-y-3">
      <h2 id="receipt-title" className="text-center text-xl font-black tracking-[-0.02em]">
        Erstattungsbeleg
      </h2>
      <ReceiptFields label="Belegdaten">
        <ReceiptField label="Beleg-Nr">
          {receipt.receiptNumber ?? <span className="text-ink-soft">wird nachgereicht</span>}
        </ReceiptField>
        <ReceiptField label="Erstattet am">{formatReceiptDateTime(receipt.refundedAt)}</ReceiptField>
        {receipt.originalReceiptNumber !== null && (
          <ReceiptField label="Zum Beleg">{receipt.originalReceiptNumber}</ReceiptField>
        )}
        <ReceiptField label="Bezahlt am">{formatReceiptDateTime(receipt.paidAt)}</ReceiptField>
        {receipt.pickupNumber !== null && <ReceiptField label="Abholnummer">{receipt.pickupNumber}</ReceiptField>}
      </ReceiptFields>
    </section>
    <ReceiptPositions lines={receipt.lines} />
    <div className="space-y-1 border-t-2 border-ink pt-2">
      <TotalLine label="Erstattet" cents={receipt.totalCents} strong />
      <p className="text-xs text-ink-soft">{refundMethodLabel(receipt.method)}</p>
    </div>
    <ReceiptVatTotals totals={receipt.totalsByVat} />
    <div className="perf" />
    <ReceiptSignatureBlock signature={receipt.signature} notice={notice} />
  </article>
);

export default RefundReceiptView;
