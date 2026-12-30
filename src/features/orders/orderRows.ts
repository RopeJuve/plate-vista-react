import { eurosToCents } from "../../shared/money/formatCents";
import { billLabelText } from "../../shared/realtime/billLabel";
import type { Order, OrderRow } from "../../types";
import { unwrapList } from "../guest-ordering/menu";

/** Orders per page of the admin's order history. */
export const ORDERS_PAGE_SIZE = 20;

const UNAVAILABLE_ITEM = "Unavailable item";

/** One page of `GET /orders`, and how many orders there are in all. */
export const readOrdersPayload = (data: unknown): { orders: Order[]; total: number } => {
  const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const orders = unwrapList(data, ["orders", "items", "data"]) as Order[];
  const total =
    typeof record?.total === "number" ? record.total : typeof record?.count === "number" ? record.count : orders.length;
  return { orders, total };
};

const lineItems = (order: Order): OrderRow["menuItems"] => {
  const protocolItems = (order as { items?: Array<{ title?: string; quantity?: number }> }).items;
  if (protocolItems) {
    return protocolItems.map((item) => ({ title: item.title || UNAVAILABLE_ITEM, quantity: item.quantity || 0 }));
  }
  return (order.menuItems || []).flatMap((item) =>
    typeof item === "object" && item.product
      ? [{ title: item.product.title ?? UNAVAILABLE_ITEM, quantity: item.quantity || 0 }]
      : []
  );
};

/** An order's total in cents; older order payloads only carry a euro `totalPrice`. */
const orderTotalCents = (order: Order): number => {
  const { totalCents } = order as { totalCents?: number };
  if (typeof totalCents === "number" && Number.isFinite(totalCents)) {
    return Math.round(totalCents);
  }
  return typeof order.totalPrice === "number" ? eurosToCents(order.totalPrice) : 0;
};

type RefundableItem = { quantity?: number; refundedQuantity?: number; unitPriceCents?: number };

/** Whether an order's items were refunded: all that cost something, or some of them. */
const orderRefunded = (order: Order): OrderRow["refunded"] => {
  const paid = ((order as { items?: RefundableItem[] }).items ?? []).filter(({ unitPriceCents }) => unitPriceCents !== 0);
  if (!paid.some(({ refundedQuantity }) => refundedQuantity)) {
    return undefined;
  }
  return paid.every(({ quantity = 0, refundedQuantity = 0 }) => refundedQuantity >= quantity) ? "full" : "part";
};

const orderLocation = (order: Order, tableNumbersById: Record<string, number>): string | number =>
  order.kind === "pickup"
    ? billLabelText({ kind: "pickup", pickupNumber: order.pickupNumber })
    : order.tableNumber ??
      order.table?.tableNumber ??
      tableNumbersById[String((order as { tableId?: string }).tableId ?? "")] ??
      "";

/**
 * Orders as rows of the admin's order table. A protocol order carries only
 * `tableId`, so the table number is resolved against `tableNumbersById`;
 * legacy payloads that already embed the number still win. A Pickup has no table
 * and shows its Pickup Number there.
 */
export const toOrderRows = (orders: Order[] = [], tableNumbersById: Record<string, number> = {}): OrderRow[] =>
  orders.map((order) => {
    const menuItems = lineItems(order);
    return {
      user: typeof order.user === "string" ? order.user : order.user?.username || "Guest User",
      menuItems,
      quantity: menuItems.reduce((total, item) => total + (item.quantity || 0), 0),
      totalPrice: orderTotalCents(order),
      orderStatus: (order as { status?: string }).status || order.orderStatus,
      location: orderLocation(order, tableNumbersById),
      orderId: order._id,
      pickupSessionId: order.kind === "pickup" ? order.sessionId : undefined,
      refunded: orderRefunded(order),
    };
  });

/** The last six characters of an order id, as staff read it out: "#A1B2C3". */
export const shortOrderId = (orderId?: string): string => (orderId ? `#${orderId.slice(-6).toUpperCase()}` : "");
