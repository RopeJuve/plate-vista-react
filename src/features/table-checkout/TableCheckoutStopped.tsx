import CheckoutStopped from "../checkout/CheckoutStopped";
import { messageFor, type StoppedState, type StoppedTexts } from "../checkout/stoppedMessage";
import { guestTablePath, paymentReturnPath, SHOW_BILL } from "../guest-ordering/guestTablePaths";
import type { GuestSession } from "../guest-ordering/types";
import { receiptPath } from "../payments/billPayment";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";

type TableCheckoutStoppedProps = {
  session: GuestSession;
  profile: PublicProfileState;
  state: StoppedState;
  onRetry: () => void;
  onBack: () => void;
};

const TEXTS: StoppedTexts = {
  timeUp: {
    title: "Time to pay ran out",
    text: "Going back checks first whether a payment went through. If none did, you can order more or pay again.",
  },
  expired: {
    title: "Time to pay ran out",
    text: "The bill isn't paid. Go back to it to order more or to pay again.",
  },
  stopped: {
    title: "This payment was stopped",
    text: "Someone at your table or the staff stopped it, so the bill isn't paid. Go back to it to order more or to pay.",
  },
  alreadyPaid: {
    title: "This bill is already paid",
    text: "It was paid in the meantime, so you don't need to pay again.",
  },
  beingConfirmed: {
    title: "This bill is being paid",
    text: "The payment is being confirmed, so there is nothing for you to pay now. This page changes when it's done.",
  },
  settling: {
    title: "Checking your bill…",
    text: "The staff have taken over the bill, so it can't be paid here now. This only takes a moment.",
  },
  paymentFailed: {
    title: "The payment didn't go through",
    text: "The bill isn't paid. Go back to it to pay again or to order more.",
  },
  none: {
    title: "There is no payment to continue",
    text: "Nobody is paying this bill online right now. Go back to it to pay or to order more.",
  },
  notLoaded: {
    title: "The payment couldn't be loaded",
    text: "You haven't been charged. Check your connection and try again, or pay with the staff.",
  },
  unsure: {
    title: "We couldn't check your payment",
    text: "Check your connection and try again before you pay again, so you know for sure where it stands. The staff can help too.",
  },
  notCancelled: {
    title: "We couldn't check your payment",
    text: "Please try again, so you know for sure whether the bill is paid. The staff can help too.",
  },
};

/** A table's Checkout when the guest can't pay on it now: what that means for the bill. */
const TableCheckoutStopped = ({ session, state, ...page }: TableCheckoutStoppedProps) => (
  <CheckoutStopped
    {...page}
    state={state}
    message={messageFor(TEXTS, state)}
    back={{ label: "Back to your bill", to: guestTablePath(session), state: SHOW_BILL }}
    paid={{
      label: "See the receipt",
      to:
        state.stage === "alreadyPaid" && state.receiptToken
          ? receiptPath(state.receiptToken)
          : paymentReturnPath(session),
    }}
  />
);

export default TableCheckoutStopped;
