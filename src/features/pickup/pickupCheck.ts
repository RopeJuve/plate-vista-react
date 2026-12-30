import type { BoardSession, Order, SessionBill } from "../../shared/realtime/protocol";

export type PickupStage = "loading" | "waiting" | "paid" | "discarded";

export type PickupCheck = {
  stage: PickupStage;
  number: number | null;
  guestName: string | null;
  order: Order | undefined;
};

/**
 * One Pickup from what the board and its bill know. The payment's answer reaches the bill before the
 * board hears of it, and once the Pickup is handed over only the bill still has it.
 */
export const pickupCheck = (
  session: BoardSession | undefined,
  boardOrder: Order | undefined,
  bill: SessionBill | null
): PickupCheck => {
  const number = session?.pickupNumber ?? bill?.session.pickupNumber ?? null;
  // Closed is final, so the bill may know it before the board does.
  const discarded = bill?.session.status === "closed" && !bill.payment;
  const known = Boolean(session || bill);
  return {
    stage: number !== null ? "paid" : discarded ? "discarded" : known ? "waiting" : "loading",
    number,
    guestName: session?.guestName ?? bill?.session.guestName ?? null,
    order: session?.heldOrder ?? boardOrder ?? bill?.orders[0],
  };
};
