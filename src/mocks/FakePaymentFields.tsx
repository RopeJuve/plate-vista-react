import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { plateVistaConfig } from "../Config/plateVista.config";
import PaymentFieldsLayout from "../features/checkout/PaymentFieldsLayout";
import PaymentPlaceholder from "../features/checkout/PaymentPlaceholder";
import type { PaymentFieldsHandle, PaymentFieldsProps, PaymentReport } from "../features/checkout/paymentReport";
import { DECLINED_CARD, fakePaymentSettings } from "./fakePaymentSettings";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Asks the test server to take the payment, as Stripe would: our mocks, and the API's full-stack test
 * server at the same address.
 */
const pay = async (clientSecret: string): Promise<PaymentReport> => {
  const [checkoutId] = clientSecret.split("_secret_");
  const { origin } = new URL(plateVistaConfig.VITE_VERCEL_API_URL ?? "", window.location.origin);
  try {
    const answer = await fetch(`${origin}/__e2e/checkout/${checkoutId}/pay`, { method: "POST" });
    return answer.ok ? { type: "complete" } : { type: "failed", message: "" };
  } catch {
    return { type: "failed", message: "" };
  }
};

const Field = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <div>
    <Label htmlFor={`fake-${label}`} className="font-bold">
      {label}
    </Label>
    <Input
      id={`fake-${label}`}
      className="mt-2 text-base"
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  </div>
);

/**
 * Stands in for Stripe's fields in tests and in `npm run dev` with mocks; a build never has it. It looks
 * like them and reports what they would, but takes no payment: don't type a real card into it.
 */
const FakePaymentFields = forwardRef<PaymentFieldsHandle, PaymentFieldsProps>(
  ({ fields: { clientSecret }, onReport }, ref) => {
    const [{ load, wallet }] = useState(fakePaymentSettings);
    const [email, setEmail] = useState("");
    const [card, setCard] = useState("");
    const [expiry, setExpiry] = useState("");
    const [code, setCode] = useState("");
    const canPay = email.includes("@") && card.replace(/\D/g, "").length >= 12;

    useEffect(() => {
      if (!load) {
        onReport({ type: "ready" });
      } else if (load === "fail") {
        onReport({ type: "loadFailed" });
      }
    }, [load, onReport]);

    useEffect(() => onReport({ type: "canPay", canPay }), [canPay, onReport]);

    const confirm = async (declined = false) => {
      onReport({ type: "paying" });
      onReport(declined ? { type: "failed", message: "Your card was declined." } : await pay(clientSecret));
    };

    useImperativeHandle(ref, () => ({ pay: () => void confirm(card.trim() === DECLINED_CARD) }));

    if (load) {
      return <PaymentPlaceholder />;
    }
    return (
      <PaymentFieldsLayout
        walletsShown={Boolean(wallet)}
        wallets={
          <button
            type="button"
            className="h-11 w-full rounded-md bg-ink font-semibold text-paper"
            onClick={() => void confirm()}
          >
            {wallet}
          </button>
        }
        contact={<Field label="Email" value={email} onChange={setEmail} />}
        methods={
          <>
            <Field label="Card number" value={card} onChange={setCard} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Expiry date" value={expiry} onChange={setExpiry} />
              <Field label="Security code" value={code} onChange={setCode} />
            </div>
          </>
        }
      />
    );
  }
);
FakePaymentFields.displayName = "FakePaymentFields";

export default FakePaymentFields;
