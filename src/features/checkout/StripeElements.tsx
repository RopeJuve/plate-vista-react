import { forwardRef, useImperativeHandle, useState } from "react";
import {
  ContactDetailsElement,
  ExpressCheckoutElement,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout";
import { useStripeReports } from "./hooks/useStripeReports";
import PaymentFieldsLayout from "./PaymentFieldsLayout";
import PaymentPlaceholder from "./PaymentPlaceholder";
import type { PaymentFieldsHandle, PaymentFieldsProps } from "./paymentReport";

/** Wallets have their own buttons on top, so they are not offered a second time among the other methods. */
const PAYMENT_OPTIONS = { wallets: { applePay: "never", googlePay: "never" } } as const;

/** Stripe's own fields: the wallet buttons, the email Stripe asks for, and the restaurant's other ways to pay. */
const StripeElements = forwardRef<PaymentFieldsHandle, Omit<PaymentFieldsProps, "fields">>(
  ({ totalCents, onReport }, ref) => {
    const loaded = useCheckoutElements();
    const { confirm, reportReady, reportLoadFailed } = useStripeReports({ loaded, totalCents, onReport });
    const [walletsShown, setWalletsShown] = useState(false);

    useImperativeHandle(ref, () => ({ pay: () => void confirm() }), [confirm]);

    if (loaded.type !== "success") {
      return <PaymentPlaceholder />;
    }
    return (
      <PaymentFieldsLayout
        walletsShown={walletsShown}
        wallets={
          <ExpressCheckoutElement
            onConfirm={(event) => void confirm({ expressCheckoutConfirmEvent: event })}
            onAvailablePaymentMethodsChange={({ paymentMethods }) =>
              setWalletsShown(Object.values(paymentMethods ?? {}).some((method) => method?.available))
            }
          />
        }
        contact={<ContactDetailsElement onLoadError={reportLoadFailed} />}
        methods={<PaymentElement options={PAYMENT_OPTIONS} onReady={reportReady} onLoadError={reportLoadFailed} />}
      />
    );
  }
);
StripeElements.displayName = "StripeElements";

export default StripeElements;
