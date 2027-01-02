import CheckoutStopped from "../checkout/CheckoutStopped";
import { messageFor, type StoppedState, type StoppedTexts } from "../checkout/stoppedMessage";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { pickupOrderPath, pickupStatusPath } from "./guestPickupPaths";

/** The others only happen to a bill that several people can settle. */
type PickupStopped = Exclude<StoppedState, { stage: "beingConfirmed" | "settling" | "paymentFailed" }>;

type PickupCheckoutStoppedProps = {
  slug: string;
  pickupToken: string;
  profile: PublicProfileState;
  state: PickupStopped;
  onRetry: () => void;
  onBack: () => void;
};

const TEXTS: StoppedTexts<PickupStopped> = {
  timeUp: {
    title: "Time to pay ran out",
    text: "Going back checks first whether a payment went through. If none did, your cart is still here and you can pay again.",
  },
  expired: {
    title: "Time to pay ran out",
    text: "Nothing was ordered. Your cart is still here, so you can go back and pay again.",
  },
  stopped: {
    title: "This payment was stopped",
    text: "It was cancelled in another tab or on another device. Nothing was ordered, and your cart is still here.",
  },
  alreadyPaid: {
    title: "This order is already paid",
    text: "It was paid in another tab or on another device, so you don't need to pay again.",
  },
  none: {
    title: "There is no payment to continue",
    text: "Go back to your order and press pay to open it again. Your cart is still here.",
  },
  notLoaded: {
    title: "The payment couldn't be loaded",
    text: "You haven't been charged. Check your connection and try again.",
  },
  unsure: {
    title: "We couldn't check your payment",
    text: "Check your connection and try again before you pay again, so you know for sure where it stands.",
  },
  notCancelled: {
    title: "We couldn't check your payment",
    text: "Please try again, so you know for sure whether your order was placed. Your cart is still here.",
  },
};

/** A Pickup's Checkout when the guest can't pay on it now: what that means for their order. */
const PickupCheckoutStopped = ({ slug, pickupToken, state, ...page }: PickupCheckoutStoppedProps) => (
  <CheckoutStopped
    {...page}
    state={state}
    message={messageFor(TEXTS, state)}
    back={{ label: "Back to your order", to: pickupOrderPath(slug) }}
    paid={{ label: "See your order", to: pickupStatusPath(slug, pickupToken) }}
  />
);

export default PickupCheckoutStopped;
