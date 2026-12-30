import { useEffect, useState } from "react";
import { fetchPickupAvailability } from "../../online-pickup/onlinePickupApi";
import { missingForPayments } from "../missingForPayments";
import { fetchPaymentSetup } from "../paymentSetupApi";

export type PaymentReadiness =
  | { status: "checking" | "ready" | "unknown" }
  /** Guests are turned away until these are done. */
  | { status: "missing"; steps: string[] }
  /** The server can't take Pickups yet, which nobody at the restaurant can change. */
  | { status: "serverNotReady" };

/**
 * Whether guests can pay on the order page. The API's own answer to guests decides; what is behind
 * a "no" is only looked up then. Paused or closed is not a gap in the setup, so it reads as ready.
 */
export const usePaymentReadiness = (slug: string, owner: boolean): PaymentReadiness => {
  const [readiness, setReadiness] = useState<PaymentReadiness>({ status: "checking" });

  useEffect(() => {
    let cancelled = false;
    const check = async (): Promise<PaymentReadiness> => {
      try {
        const { reason } = await fetchPickupAvailability(slug);
        if (reason === "PICKUP_UNAVAILABLE") {
          return { status: "serverNotReady" };
        }
        return reason === "ONLINE_PAYMENT_UNAVAILABLE"
          ? { status: "missing", steps: missingForPayments(await fetchPaymentSetup(owner)) }
          : { status: "ready" };
      } catch {
        return { status: "unknown" };
      }
    };
    setReadiness({ status: "checking" });
    void check().then((next) => {
      if (!cancelled) {
        setReadiness(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug, owner]);

  return readiness;
};
