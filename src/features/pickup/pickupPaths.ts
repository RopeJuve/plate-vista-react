export const COUNTER_PATH = "/bar/counter";
export const PICKUPS_PATH = "/bar?view=pickups";

/** Where a Pickup is paid, and where its number and receipt are found again. */
export const pickupPath = (sessionId: string) => `/bar/pickup/${encodeURIComponent(sessionId)}`;

/** The pad with an unpaid order on it. */
export const editPickupPath = (sessionId: string) => `${COUNTER_PATH}/${encodeURIComponent(sessionId)}`;
