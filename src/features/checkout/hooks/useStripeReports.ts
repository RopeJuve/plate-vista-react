import { useCallback, useEffect, useRef } from "react";
import type { StripeCheckoutElementsValue, StripeUseCheckoutElementsResult } from "@stripe/react-stripe-js/checkout";
import type { PaymentReport } from "../paymentReport";

/** A connection that hangs makes Stripe's library say nothing at all. */
const LOAD_TIMEOUT_MS = 20_000;

type ConfirmOptions = Parameters<StripeCheckoutElementsValue["confirm"]>[0];

/** What we ask for is what Stripe charges. Stripe also refuses a payment whose total the page never read. */
const chargesExactly = (checkout: StripeCheckoutElementsValue, totalCents: number) =>
  checkout.total.total.minorUnitsAmount === totalCents &&
  checkout.currency === "eur" &&
  checkout.minorUnitsAmountDivisor === 100;

/** Puts what Stripe's library says into the page's own words, and confirms the payment with it. */
export const useStripeReports = ({
  loaded,
  totalCents,
  onReport,
}: {
  loaded: StripeUseCheckoutElementsResult;
  totalCents: number;
  onReport: (report: PaymentReport) => void;
}) => {
  const ready = useRef(false);
  const checkout = loaded.type === "success" ? loaded.checkout : null;
  const unusable = loaded.type === "error" || (checkout !== null && !chargesExactly(checkout, totalCents));
  const canPay = checkout?.canConfirm ?? false;
  const status = checkout?.status.type;

  const reportReady = useCallback(() => {
    ready.current = true;
    onReport({ type: "ready" });
  }, [onReport]);

  const reportLoadFailed = useCallback(() => onReport({ type: "loadFailed" }), [onReport]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!ready.current) {
        reportLoadFailed();
      }
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [reportLoadFailed]);

  useEffect(() => {
    if (unusable) {
      reportLoadFailed();
    }
  }, [reportLoadFailed, unusable]);

  useEffect(() => onReport({ type: "canPay", canPay }), [canPay, onReport]);

  useEffect(() => {
    if (status === "expired" || status === "complete") {
      onReport({ type: status });
    }
  }, [onReport, status]);

  const confirm = useCallback(
    async (options?: ConfirmOptions) => {
      if (!checkout) {
        return;
      }
      onReport({ type: "paying" });
      try {
        const result = await checkout.confirm({ redirect: "if_required", ...options });
        onReport(result.type === "success" ? { type: "complete" } : { type: "failed", message: result.error.message });
      } catch {
        // Stripe throws for mistakes of ours, in words that are not for guests.
        onReport({ type: "failed", message: "" });
      }
    },
    [checkout, onReport]
  );

  return { confirm, reportReady, reportLoadFailed };
};
