import type { SessionKind } from "../../shared/realtime/protocol";
import { unpaidBill } from "./bill";
import { releasedOrder } from "./pickups";

/** An order as `GET /orders` lists it: with what its bill is for. A table is still only its `tableId`. */
type HistoryOrder = ReturnType<typeof releasedOrder> & { kind: SessionKind; pickupNumber: number | null };

const orders: HistoryOrder[] = [
  { ...releasedOrder("served"), kind: "pickup", pickupNumber: 47 },
  { ...unpaidBill.orders[0], kind: "table", pickupNumber: null },
];

/** `GET /orders`: a Pickup's order and one of table 4. */
export const orderHistory = { orders, total: orders.length };
