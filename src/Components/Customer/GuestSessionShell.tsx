import { useGuestBill } from "../../features/guest-ordering/GuestBillProvider";
import { usePaymentReturn } from "../../features/guest-ordering/hooks/usePaymentReturn";
import TableClosed from "../../features/guest-ordering/TableClosed";
import { usePublicProfile } from "../../features/restaurant-profile/hooks/usePublicProfile";
import { useRealtime } from "../../shared/realtime/RealtimeProvider";
import ConfirmingPayment from "./ConfirmingPayment";
import GuestMenu from "./GuestMenu";

/** A guest's visit while the table is open, confirming an online payment they came back from, and the thank-you once staff close it. */
const GuestSessionShell = ({ sessionId, qrCode, slug }: { sessionId: string; qrCode: string; slug: string }) => {
  const profile = usePublicProfile(slug);
  const { closed } = useGuestBill();
  const { sessionEnded } = useRealtime();
  const paymentReturn = usePaymentReturn(sessionId);

  if (closed || sessionEnded) {
    return <TableClosed sessionId={sessionId} qrCode={qrCode} profile={profile} />;
  }
  if (paymentReturn.stage === "CONFIRMING" || paymentReturn.stage === "TIMED_OUT") {
    return <ConfirmingPayment timedOut={paymentReturn.stage === "TIMED_OUT"} onCheckAgain={paymentReturn.checkAgain} />;
  }
  return <GuestMenu profile={profile} paymentNotCompleted={paymentReturn.stage === "NOT_COMPLETED"} />;
};

export default GuestSessionShell;
