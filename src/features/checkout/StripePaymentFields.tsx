import { forwardRef, useState } from "react";
import { CheckoutElementsProvider } from "@stripe/react-stripe-js/checkout";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { PaymentFieldsHandle, PaymentFieldsProps } from "./paymentReport";
import { stripeAppearance, stripeFonts } from "./stripeAppearance";
import StripeElements from "./StripeElements";

/** The app is in English, whatever language the phone is set to. */
const LOCALE = "en";

/**
 * Stripe's fields for one payment, and the only way into Stripe's library: with `StripeElements` and
 * `stripeAppearance` it is all that knows of it. The page hears of them through `PaymentReport`.
 * Stripe's script is loaded when this first shows, so never outside the Checkout. Show it with another
 * `key` to load everything again.
 *
 * Tests and the browser tests get `mocks/FakePaymentFields` in its place.
 */
const StripePaymentFields = forwardRef<PaymentFieldsHandle, PaymentFieldsProps>(
  ({ fields: { clientSecret, publishableKey, stripeAccountId }, totalCents, onReport }, ref) => {
    // Once: Stripe's provider takes neither another library nor another secret later.
    const [stripe] = useState(() => loadStripe(publishableKey, { stripeAccount: stripeAccountId, locale: LOCALE }));

    return (
      <CheckoutElementsProvider
        stripe={stripe}
        options={{ clientSecret, elementsOptions: { appearance: stripeAppearance, fonts: stripeFonts } }}
      >
        <StripeElements ref={ref} totalCents={totalCents} onReport={onReport} />
      </CheckoutElementsProvider>
    );
  }
);
StripePaymentFields.displayName = "StripePaymentFields";

export default StripePaymentFields;
