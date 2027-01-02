import { useCallback, useEffect } from "react";
import { Navigate } from "react-router-dom";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import CheckoutPage from "../checkout/CheckoutPage";
import type { CheckoutState } from "../checkout/checkoutState";
import HostedCheckout from "../checkout/HostedCheckout";
import { useCheckout } from "../checkout/hooks/useCheckout";
import { useGuestAuth } from "../guest-ordering/GuestAuthContext";
import { guestTablePath, paymentReturnPath, SHOW_BILL } from "../guest-ordering/guestTablePaths";
import TableClosed from "../guest-ordering/TableClosed";
import type { GuestSession } from "../guest-ordering/types";
import { receiptPath } from "../payments/billPayment";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import { cancelTableCheckout } from "./cancelTableCheckout";
import { useLiveTableCheckout } from "./hooks/useLiveTableCheckout";
import TableCheckoutStopped from "./TableCheckoutStopped";

/** What the server only says to a guest of this table. */
const ACCEPTED: CheckoutState["stage"][] = ["open", "none", "expired", "over"];

/**
 * One table's bill on our own Checkout. Once it is paid the guest goes on to the receipt, by way of the
 * table's page when that has yet to come. Going back opens the bill for orders again.
 */
const TableCheckout = ({ session }: { session: GuestSession }) => {
  const profile = usePublicProfile(session.slug);
  const { session: signedIn, setSession } = useGuestAuth();
  const { read, news } = useLiveTableCheckout(session);
  const cancel = useCallback(() => cancelTableCheckout(session), [session]);
  const { state, report, retry, goBack } = useCheckout({ read, cancel, news });
  const { stage } = state;

  // Only once the server knows this visit: the app's live connection follows it, and renews one that ran
  // out by joining the table, which would open a table that is free.
  const accepted = ACCEPTED.includes(stage);
  const isSignedIn = signedIn?.sessionId === session.sessionId;
  useEffect(() => {
    if (accepted && !isSignedIn) {
      setSession(session);
    }
  }, [accepted, isSignedIn, session, setSession]);

  switch (state.stage) {
    case "loading":
    case "open":
      return (
        <CheckoutPage
          title="Pay your bill"
          hint="This pays the bill for your whole table."
          restaurant={profile}
          checkout={state}
          onReport={report}
          backLabel="Back to your bill"
          onBack={goBack}
        />
      );
    case "leaving":
      return (
        <GuestMessagePage
          profile={profile}
          title="Going back to your bill…"
          text="We're cancelling the payment. This only takes a moment."
          busy
          takesFocus
        />
      );
    case "cancelled":
      return <Navigate to={guestTablePath(session)} state={SHOW_BILL} replace />;
    case "confirming":
      return <Navigate to={paymentReturnPath(session)} replace />;
    case "paid":
      return <Navigate to={state.receiptToken ? receiptPath(state.receiptToken) : paymentReturnPath(session)} replace />;
    case "over":
      return <TableClosed takesFocus sessionId={session.sessionId} qrCode={session.qrCode} profile={profile} />;
    case "hosted":
      return <HostedCheckout url={state.url} profile={profile} />;
    case "notFound":
      // The table's page lets them join again.
      return <Navigate to={guestTablePath(session)} replace />;
    default:
      return (
        <TableCheckoutStopped session={session} profile={profile} state={state} onRetry={retry} onBack={goBack} />
      );
  }
};

export default TableCheckout;
