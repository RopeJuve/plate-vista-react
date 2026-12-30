import type { ReceiptSignature } from "../../shared/api/payments";
import ReceiptTseBlock from "./ReceiptTseBlock";

/** The TSE's proof; until it is signed, `notice` says how that stands. */
const ReceiptSignatureBlock = ({ signature, notice }: { signature: ReceiptSignature; notice: string | null }) =>
  signature.status === "SIGNED" ? (
    <ReceiptTseBlock signature={signature} />
  ) : (
    <p role="status" className="text-center text-sm font-semibold text-ink-soft">
      {notice}
    </p>
  );

export default ReceiptSignatureBlock;
