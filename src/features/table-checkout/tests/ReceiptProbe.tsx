import { useParams } from "react-router-dom";

/** Stands in for the receipt, and says which one. */
const ReceiptProbe = () => <p>Receipt {useParams().receiptToken}</p>;

export default ReceiptProbe;
