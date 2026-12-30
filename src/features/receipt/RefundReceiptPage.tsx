import { useParams } from "react-router-dom";
import { useReceipt } from "./hooks/useReceipt";
import { fetchRefundReceipt } from "./receiptApi";
import ReceiptPaper from "./ReceiptPaper";
import RefundReceiptView from "./RefundReceiptView";

/** The guest's receipt for money they got back, behind the link on their Pickup's page. Public, in German. */
const RefundReceiptPage = () => {
  const { receiptToken = "" } = useParams();
  const state = useReceipt(receiptToken, fetchRefundReceipt);

  return (
    <ReceiptPaper state={state}>
      {(receipt, notice) => <RefundReceiptView receipt={receipt} notice={notice} />}
    </ReceiptPaper>
  );
};

export default RefundReceiptPage;
