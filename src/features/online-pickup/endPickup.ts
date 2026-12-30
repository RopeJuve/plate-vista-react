import { cancelAnswer, refusedCancelAnswer, type CancelAnswer } from "./cancelAnswer";
import { cancelPickup } from "./onlinePickupApi";

/** Ends a Pickup that is still unpaid, and says where it stands, also when the server refused or didn't answer. */
export const endPickup = (pickupToken: string): Promise<CancelAnswer> =>
  cancelPickup(pickupToken).then(cancelAnswer, refusedCancelAnswer);
