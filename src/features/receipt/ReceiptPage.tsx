import { useParams } from "react-router-dom";
import { useReceipt } from "./hooks/useReceipt";
import { fetchReceipt } from "./receiptApi";
import ReceiptPaper from "./ReceiptPaper";
import ReceiptView from "./ReceiptView";

/** The guest's receipt behind the link they were given after paying. Public, in German. */
const ReceiptPage = () => {
  const { receiptToken = "" } = useParams();
  const state = useReceipt(receiptToken, fetchReceipt);

  return (
    <ReceiptPaper state={state}>{(receipt, notice) => <ReceiptView receipt={receipt} notice={notice} />}</ReceiptPaper>
  );
};

export default ReceiptPage;
