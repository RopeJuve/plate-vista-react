import CheckoutStopped, { type StoppedState, type StoppedTexts } from "../checkout/CheckoutStopped";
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
    texts={TEXTS}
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
