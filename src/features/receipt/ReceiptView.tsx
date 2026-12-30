import { TotalLine } from "../../Components/rail";
import type { Receipt } from "../../shared/api/payments";
import ReceiptHospitality from "./ReceiptHospitality";
import ReceiptMeta from "./ReceiptMeta";
import ReceiptPayment from "./ReceiptPayment";
import ReceiptPositions from "./ReceiptPositions";
import ReceiptSignatureBlock from "./ReceiptSignatureBlock";
import ReceiptVatTotals from "./ReceiptVatTotals";
import RestaurantHeader from "./RestaurantHeader";

/** The guest's receipt as the restaurant must hand it out; `notice` stands in for the TSE block until it is signed. */
const ReceiptView = ({ receipt, notice }: { receipt: Receipt; notice: string | null }) => (
  <article className="space-y-5 text-left">
    <RestaurantHeader restaurant={receipt.restaurant} />
    <div className="perf" />
    <ReceiptMeta receipt={receipt} />
    <ReceiptPositions lines={receipt.lines} />
    <div className="border-t-2 border-ink pt-2">
      <TotalLine label="Summe" cents={receipt.totalCents} strong />
    </div>
    <ReceiptVatTotals totals={receipt.totalsByVat} />
    <div className="perf" />
    <ReceiptPayment receipt={receipt} />
    <div className="perf" />
    <ReceiptHospitality />
    <div className="perf" />
    <ReceiptSignatureBlock signature={receipt.signature} notice={notice} />
    <p className="pt-2 text-center text-sm font-bold">Danke für Ihren Besuch!</p>
  </article>
);

export default ReceiptView;
