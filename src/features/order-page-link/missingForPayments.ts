import type { PayoutAccount, TseStatus } from "../../shared/api/payments";
import { payoutAccountStage, type PayoutAccountStage } from "../kasse/payoutAccountStage";

/** What the dashboard could find out about online payments; `null` when a part could not be read. */
export type PaymentSetup = {
  tse: TseStatus | null;
  /**
   * The owner sees the Payout Account itself. An admin only learns whether it can take payments.
   * `NOT_CONFIGURED`: this server has no online payments at all.
   */
  payout: { account: PayoutAccount } | { ready: boolean } | "NOT_CONFIGURED" | null;
};

const PAYOUT_STEPS: Record<Exclude<PayoutAccountStage, "READY">, string> = {
  NOT_CONNECTED: "Set up the Payout Account. Stripe pays your money out to it.",
  UNFINISHED: "Finish setting up the Payout Account.",
  UNDER_REVIEW: "Stripe is still reviewing your Payout Account. This can take up to a few days.",
};

const payoutStep = (payout: PaymentSetup["payout"]): string | null => {
  if (!payout || payout === "NOT_CONFIGURED") {
    return null;
  }
  if ("ready" in payout) {
    return payout.ready ? null : "Ask the owner to finish setting up the Payout Account.";
  }
  const stage = payoutAccountStage(payout.account);
  if (stage !== "READY") {
    return PAYOUT_STEPS[stage];
  }
  return payout.account.onlinePaymentsEnabled ? null : "Switch online payments on.";
};

/**
 * What still has to be done once the API says that online payments are not available.
 * Never empty: with nothing to point at, it says where to look.
 */
export const missingForPayments = ({ tse, payout }: PaymentSetup): string[] => {
  if (payout === "NOT_CONFIGURED") {
    return ["Online payments aren't available on this server yet."];
  }
  const steps = [tse?.active === false ? "Activate the TSE. It signs every payment." : null, payoutStep(payout)].filter(
    (step) => step !== null
  );
  if (steps.length) {
    return steps;
  }
  return payout && "ready" in payout
    ? ["Ask the owner to check online payments."]
    : ["Check the TSE and online payments."];
};
