import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { checkoutKind } from "../../checkout/checkoutSetting";
import { startOnlinePayment } from "../../payments/onlinePaymentApi";
import { useGuestAuth } from "../GuestAuthContext";
import { useGuestBill } from "../GuestBillProvider";
import { tableCheckoutPath } from "../guestTablePaths";
import { onlinePaymentStartProblem } from "../onlinePaymentStart";

/**
 * Takes the guest to where they pay the whole bill online: the Checkout in the app, or
 * the hosted page when the app is set to it or the payment that runs was started there.
 * On a frozen bill the server answers with the same page again, so "Continue
 * to payment" uses this too. A second tap while one start is running does
 * nothing. A refusal is put into words in `message`; when the bill is no
 * longer payable online it is read again, so the button goes away.
 */
export const usePayOnline = () => {
  const { session } = useGuestAuth();
  const { recheckBill } = useGuestBill();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const starting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const start = useCallback(async () => {
    if (starting.current || !session) {
      return;
    }
    starting.current = true;
    setPending(true);
    setMessage("");
    try {
      const { url, stripeFields } = await startOnlinePayment(session.sessionId, session.token, checkoutKind());
      // Stays pending: the guest is leaving for the payment page.
      if (stripeFields) {
        navigate(tableCheckoutPath(session));
      } else {
        window.location.assign(url);
      }
    } catch (error) {
      starting.current = false;
      const problem = onlinePaymentStartProblem(error);
      if (problem.unavailable) {
        recheckBill();
      }
      if (mounted.current) {
        setMessage(problem.message);
        setPending(false);
      }
    }
  }, [navigate, recheckBill, session]);

  return { start, pending, message };
};

export type PayOnline = ReturnType<typeof usePayOnline>;
