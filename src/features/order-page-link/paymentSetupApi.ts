import { fetchCardReaders } from "../kasse/cardReadersApi";
import { fetchPayoutAccount } from "../kasse/payoutAccountApi";
import { payoutProblem } from "../kasse/payoutAccountStage";
import { fetchTse } from "../kasse/tseApi";
import type { PaymentSetup } from "./missingForPayments";

/** Only the owner may read the Payout Account; the card readers tell an admin whether it is ready. */
const fetchPayout = async (owner: boolean): Promise<PaymentSetup["payout"]> => {
  try {
    return owner
      ? { account: await fetchPayoutAccount() }
      : { ready: (await fetchCardReaders()).payoutAccountReady };
  } catch (error) {
    return payoutProblem(error) === "NOT_CONFIGURED" ? "NOT_CONFIGURED" : null;
  }
};

/** Reads what it can about the TSE and the Payout Account; never rejects. */
export const fetchPaymentSetup = async (owner: boolean): Promise<PaymentSetup> => {
  const [tse, payout] = await Promise.all([fetchTse().catch(() => null), fetchPayout(owner)]);
  return { tse, payout };
};
