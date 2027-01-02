/**
 * FE-02 — Protocol v2.8 types.
 *
 * Mirrors `docs/PROTOCOL.md` exactly. This is the single source of truth for
 * every shape that travels over the WebSocket. No optional "alternative"
 * fields (e.g. `title | name`) — if the server doesn't send it, we don't type it.
 */

import type {
  BillFreeze,
  CardReaderAvailability,
  CardReaderPayment,
  OnlinePaymentRefund,
  Payment,
  NamedBillOwner,
  PaymentFailureReason,
  PaymentMethod,
  Refund,
  VatRate,
} from "../api/payments";

export const PROTOCOL_VERSION = "2";

// ---------------------------------------------------------------------------
// Domain enums
// ---------------------------------------------------------------------------

export type OrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "cancelled";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "served",
  "cancelled",
];

/** Status moves pending → accepted → preparing → ready → served. */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["served"],
  served: [],
  cancelled: [],
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
};

/** A Pickup is not served at a table: its last step is handing it over the counter. */
export const HAND_OVER = "Hand over";

/** The next allowed staff action for a given status, or null if none. */
export const NEXT_STAFF_ACTION: Record<OrderStatus, { next: OrderStatus; label: string } | null> = {
  pending: { next: "accepted", label: "Accept" },
  accepted: { next: "preparing", label: "Start" },
  preparing: { next: "ready", label: "Ready" },
  ready: { next: "served", label: "Served" },
  served: null,
  cancelled: null,
};

export type SessionStatus = "open" | "paying" | "closed";
/** 2.8: a table's visit, or a Pickup, which has no table. */
export type SessionKind = "table" | "pickup";
export type TableStatus = "vacant" | "occupied" | "reserved";
export type Station = "kitchen" | "bar";

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------

export interface OrderItem {
  productId: string;
  title: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  notes: string;
  station: Station;
  vatRate: VatRate;
  /** 2.8: how many of `quantity` were refunded; `quantity` and `lineTotalCents` stay as ordered. */
  refundedQuantity?: number;
}

/** One station's part of an order, with its own status. */
export interface Ticket {
  station: Station;
  status: OrderStatus;
  cancelReason: string;
}

export interface Order {
  _id: string;
  restaurantId: string;
  sessionId: string;
  /** `null` for a Pickup. */
  tableId: string | null;
  clientOrderId: string;
  /** The slowest ticket that is not cancelled. */
  status: OrderStatus;
  /** 2.8: the order of an unpaid Pickup. It is no station's ticket yet. Absent from older servers. */
  held?: boolean;
  rev: number;
  /** One per station the order has items for. */
  tickets: Ticket[];
  items: OrderItem[];
  totalCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  _id: string;
  /** 2.8. Absent from older servers, whose sessions are all a table's. */
  kind?: SessionKind;
  /** `null` for a Pickup, like `tableNumber`. */
  tableId: string | null;
  tableNumber: number | null;
  /** 2.8: `null` until the Pickup is paid, and for a table. */
  pickupNumber?: number | null;
  /** 2.8: the name a Pickup is for, `null` when none was given. */
  guestName?: string | null;
  /** 2.8: what was given back of a Pickup's payment, 0 when nothing was. */
  refundedCents?: number;
  status: SessionStatus;
  openedAt: string;
  closedAt: string | null;
  /** Code late guests enter to join this open table, `null` for a Pickup. Staff board only. */
  joinCode?: string | null;
}

/** A table or Pickup closed in the last 12 hours (`GET /staff/board` → `recentlyClosed`). */
export interface ClosedSession {
  _id: string;
  kind?: SessionKind;
  tableId: string | null;
  tableNumber: number | null;
  pickupNumber?: number | null;
  guestName?: string | null;
  status: "closed";
  openedAt: string;
  closedAt: string;
  /** Without what was refunded. */
  totalCents: number;
  refundedCents?: number;
}

/** GET /api/v1/sessions/:sessionId/bill — open or closed, cancelled orders excluded. */
export interface SessionBill {
  sessionId: string;
  session: Omit<Session, "joinCode" | "tableNumber"> & { tableNumber?: number | null };
  orders: Order[];
  totalCents: number;
  /** The payment that settled this bill, or null while it is unpaid. */
  payment: Payment | null;
  /** 2.8, as staff get them: the bill's Refunds, oldest first. Absent from older servers. */
  refunds?: Refund[];
  /** 2.5: whether the guest may pay this bill online now. */
  canPayOnline: boolean;
  /** 2.7: why the bill is frozen; null unless the session is `paying`. */
  freeze?: BillFreeze | null;
  /** 2.7, staff only: whether the pay panel offers a card reader. */
  cardReader?: CardReaderAvailability;
  /** 2.7, staff only: the bill's current card reader attempt (IN_PROGRESS, or the last FAILED one). */
  cardReaderPayment?: CardReaderPayment | null;
}

export interface BoardTable {
  _id: string;
  tableNumber: number;
  capacity: number;
  status: TableStatus;
  qrCode: string;
}

/** An open session in `GET /staff/board` (protocol 2.4). */
export interface BoardSession extends Session {
  /**
   * The payment that settled this session's bill, or null while it is unpaid.
   * Missing when the API predates 2.4.
   */
  payment?: Payment | null;
  /** 2.8: the order of a Pickup waiting for its payment; `null` once paid and for a table. */
  heldOrder?: Order | null;
}

/** GET /api/v1/staff/board */
export interface StaffBoard {
  sessions: BoardSession[];
  orders: Order[];
  tables: BoardTable[];
  /** Newest first, at most 50. Their orders are not in `orders`; load the bill. */
  recentlyClosed: ClosedSession[];
}

/** Public/staff menu item shape (REST, `GET /menu-items`, `GET /r/:slug/menu-items`). */
export interface MenuItem {
  _id: string;
  title: string;
  description: string;
  priceCents: number;
  image: string;
  category: string;
  inStock: boolean;
  station: Station;
  popular: boolean;
  archived?: boolean;
}

/** Payload of the `menu.updated` socket event — a partial projection of MenuItem. */
export interface MenuUpdatedData {
  _id: string;
  title: string;
  priceCents: number;
  inStock: boolean;
  category: string;
  archived: boolean;
}

// ---------------------------------------------------------------------------
// Client -> server messages
// ---------------------------------------------------------------------------

export interface OrderCreateItemInput {
  productId: string;
  quantity: number;
  notes?: string;
}

/** 2.8: makes an order a Pickup. */
export interface PickupInput {
  guestName?: string;
}

export interface OrderCreatePayload {
  clientOrderId: string;
  items: OrderCreateItemInput[];
  /** Staff only. Ignored for guests — the server takes tableId/sessionId from the token. */
  tableId?: string;
  sessionId?: string;
  /** Staff only (2.8), in place of a table: opens a Pickup, held until it is paid. */
  pickup?: PickupInput;
}

export interface OrderUpdatePayload {
  orderId: string;
  items: OrderCreateItemInput[];
  /** 2.8, an unpaid Pickup only: left out, the name stays; blank, it is removed. */
  pickup?: PickupInput;
}

export interface OrderStatusPayload {
  orderId: string;
  status: OrderStatus;
  /** The ticket to move. Without it the server moves the whole order. */
  station?: Station;
}

export interface OrderCancelPayload {
  orderId: string;
  reason?: string;
  /** Staff only: the ticket to cancel. Without it the whole order is cancelled. */
  station?: Station;
}

/** 2.6: a guest asks for a waiter at their own table. */
export type WaiterCallPayload = Record<string, never>;

/** 2.6: staff close a table's waiter call. */
export interface WaiterDismissPayload {
  sessionId: string;
}

export type ClientMessageType =
  | "order.create"
  | "order.update"
  | "order.status"
  | "order.cancel"
  | "waiter.call"
  | "waiter.dismiss";

export type ClientPayloadOf<T extends ClientMessageType> = T extends "order.create"
  ? OrderCreatePayload
  : T extends "order.update"
  ? OrderUpdatePayload
  : T extends "order.status"
  ? OrderStatusPayload
  : T extends "order.cancel"
  ? OrderCancelPayload
  : T extends "waiter.call"
  ? WaiterCallPayload
  : T extends "waiter.dismiss"
  ? WaiterDismissPayload
  : never;

export interface OutboundMessage<T extends ClientMessageType = ClientMessageType> {
  type: T;
  requestId: string;
  payload: ClientPayloadOf<T>;
}

// ---------------------------------------------------------------------------
// Server -> requester (ack)
// ---------------------------------------------------------------------------

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "OUT_OF_STOCK"
  | "FORBIDDEN"
  | "INVALID_TRANSITION"
  | "SESSION_CLOSED"
  | "BILL_PAID"
  | "BILL_FROZEN"
  | "BILL_UNPAID"
  /** A counter order that costs nothing. */
  | "BILL_EMPTY"
  | "TABLES_DISABLED"
  | "PICKUP_DISABLED"
  /** The server is not set up for Pickups yet. Its message says so. */
  | "PICKUP_UNAVAILABLE"
  /** A guest placing or changing an order outside Opening Hours. Never answered to staff. */
  | "RESTAURANT_CLOSED"
  | "RATE_LIMITED"
  | "INTERNAL"
  | "TIMEOUT";

export interface ValidationDetails {
  fields: Record<string, string>;
}

export interface OutOfStockDetails {
  productIds: string[];
}

export interface InvalidTransitionDetails {
  from: OrderStatus;
  to: OrderStatus;
}

export interface RateLimitedDetails {
  retryAfterMs: number;
}

export type ErrorDetails =
  | ValidationDetails
  | OutOfStockDetails
  | InvalidTransitionDetails
  | RateLimitedDetails
  | Record<string, unknown>
  | undefined;

export class ProtocolError extends Error {
  code: ErrorCode;
  details?: ErrorDetails;

  constructor(code: ErrorCode, message: string, details?: ErrorDetails) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

export interface AckOrderData {
  order: Order;
}

export interface AckSuccessMessage<T = AckOrderData> {
  type: "ack";
  requestId: string;
  ok: true;
  data: T;
}

export interface AckFailureMessage {
  type: "ack";
  requestId: string;
  ok: false;
  error: { code: ErrorCode; message: string; details?: ErrorDetails };
}

export type AckMessage<T = AckOrderData> = AckSuccessMessage<T> | AckFailureMessage;

// ---------------------------------------------------------------------------
// Server -> room (events)
// ---------------------------------------------------------------------------

export interface SessionOpenedEvent {
  event: "session.opened";
  data: { session: BoardSession };
}

/** Staff room only (2.8): a Pickup was edited or paid. Replaces the session on the board, or adds it. */
export interface PickupUpdatedEvent {
  event: "pickup.updated";
  data: { session: BoardSession };
}

export interface OrderCreatedEvent {
  event: "order.created";
  data: { order: Order };
}

export interface OrderUpdatedEvent {
  event: "order.updated";
  data: { order: Order };
}

export interface OrderStatusChangedEvent {
  event: "order.statusChanged";
  data: {
    orderId: string;
    status: OrderStatus;
    rev: number;
    tickets: Ticket[];
    totalCents: number;
    /** Present when the change was for one ticket. */
    station?: Station;
    reason?: string;
  };
}

export interface SessionClosedEvent {
  event: "session.closed";
  data: { sessionId: string; tableId: string | null };
}

export interface MenuUpdatedEvent {
  event: "menu.updated";
  data: MenuUpdatedData;
}

/** Staff and session rooms: the bill was paid. */
export interface BillPaidEvent {
  event: "bill.paid";
  data: {
    sessionId: string;
    paymentId: string;
    receiptToken: string;
    method: PaymentMethod;
    totalCents: number;
  };
}

/** Staff and session rooms: the TSE signed the payment, so the receipt is final. */
export interface PaymentSignedEvent {
  event: "payment.signed";
  data: { paymentId: string; receiptToken: string };
}

/** Staff room only: signing the payment failed; it shows up in `GET /tse/failed`. */
export interface PaymentSignFailedEvent {
  event: "payment.signFailed";
  data: { paymentId: string };
}

/**
 * Staff and session rooms (2.5): a guest started paying online, or (2.7) staff started a
 * card reader payment; the session is `paying`. The 2.7 fields are absent from older servers.
 */
export interface BillFrozenEvent {
  event: "bill.frozen";
  data: {
    sessionId: string;
    expiresAt: string;
    kind?: BillFreeze["kind"];
    readerName?: string | null;
    totalCents?: number;
  };
}

/**
 * Why a frozen bill opened again (2.7): cancelled (by a guest going back or staff), expired,
 * staff recorded a payment or closed the table, or (card readers only) the card failed.
 */
export type BillUnfrozenReason = "CANCELLED" | "EXPIRED" | "STAFF_PAYMENT" | "FAILED";

/** Staff and session rooms (2.5): the payment in progress was abandoned, expired, failed or unfrozen by staff. */
export interface BillUnfrozenEvent {
  event: "bill.unfrozen";
  data: { sessionId: string; reason?: BillUnfrozenReason };
}

/**
 * Staff room only (2.7): the card was declined or the reader failed. Always followed by `bill.unfrozen`
 * FAILED; the attempt stays on the bill as FAILED (with this reason) until it is retried or replaced.
 */
export interface BillPaymentFailedEvent {
  event: "bill.paymentFailed";
  data: {
    sessionId: string;
    readerName: string;
    amountCents: number;
    reason: PaymentFailureReason;
    /** One English sentence staff can read as is. */
    message: string;
    failedAt: string;
  } & NamedBillOwner;
}

/** Staff and session rooms (2.8): money of a paid Pickup was given back. Sent once for each refund. */
export interface BillRefundedEvent {
  event: "bill.refunded";
  data: {
    sessionId: string;
    refundId: string;
    amountCents: number;
    /** Everything refunded on this bill so far. */
    refundedCents: number;
    receiptToken: string;
  };
}

/**
 * Staff room only (2.8): a Refund changed: pending, done, failed (also after it was done), signed, or signing
 * it failed. It says nothing about the order; what took effect comes with `order.updated` and `bill.refunded`.
 */
export interface RefundUpdatedEvent {
  event: "refund.updated";
  data: { refund: Refund };
}

/** Staff room only (2.5): a Late Payment was refunded. */
export interface OnlinePaymentRefundedEvent {
  event: "online_payment.refunded";
  data: { refund: OnlinePaymentRefund };
}

/** An open waiter call at a table (2.6). */
export interface WaiterCall {
  sessionId: string;
  tableId: string;
  tableNumber: number | null;
  calledAt: string;
}

/**
 * Staff and session rooms (2.6): a guest called a waiter. Also sent to a socket
 * right after it connects, for every call still open.
 */
export interface WaiterCalledEvent {
  event: "waiter.called";
  data: WaiterCall;
}

/** Staff and session rooms (2.6): staff closed the table's waiter call. */
export interface WaiterDismissedEvent {
  event: "waiter.dismissed";
  data: { sessionId: string };
}

export type ServerEvent =
  | SessionOpenedEvent
  | PickupUpdatedEvent
  | OrderCreatedEvent
  | OrderUpdatedEvent
  | OrderStatusChangedEvent
  | SessionClosedEvent
  | MenuUpdatedEvent
  | BillPaidEvent
  | PaymentSignedEvent
  | PaymentSignFailedEvent
  | BillFrozenEvent
  | BillUnfrozenEvent
  | BillPaymentFailedEvent
  | BillRefundedEvent
  | RefundUpdatedEvent
  | OnlinePaymentRefundedEvent
  | WaiterCalledEvent
  | WaiterDismissedEvent;

export type ServerEventName = ServerEvent["event"];

export type EventData<K extends ServerEventName> = Extract<ServerEvent, { event: K }>["data"];

export interface EventMessage<E extends ServerEvent = ServerEvent> {
  type: "event";
  event: E["event"];
  data: E["data"];
}

export type InboundMessage = AckMessage | EventMessage;

// ---------------------------------------------------------------------------
// Close codes
// ---------------------------------------------------------------------------

export type CloseCode = 4000 | 4001 | 4003 | 4004 | 4008 | 1000 | 1001 | 1006 | 1009;

export type CloseAction =
  | "reload" // 4000 unsupported version — stop, ask for a reload
  | "refreshToken" // 4001 token expired — refresh/re-mint ticket and reconnect
  | "logout" // 4003 forbidden — log out
  | "guestThankYou" // 4004 session closed — guest thank-you, no reconnect
  | "waitThenReconnect" // 4008 abuse — wait, then reconnect
  | "reconnectBackoff" // 1001/1006/1009 — reconnect with backoff
  | "none";

export const CLOSE_CODE_ACTIONS: Record<number, CloseAction> = {
  4000: "reload",
  4001: "refreshToken",
  4003: "logout",
  4004: "guestThankYou",
  4008: "waitThenReconnect",
  1001: "reconnectBackoff",
  1006: "reconnectBackoff",
  1009: "reconnectBackoff",
};

// ---------------------------------------------------------------------------
// Limits (mirrors PROTOCOL.md "Limits" table)
// ---------------------------------------------------------------------------

export const LIMITS = {
  MAX_MESSAGE_BYTES: 16 * 1024,
  RATE_LIMIT_MESSAGES: 10,
  RATE_LIMIT_WINDOW_MS: 10_000,
  MAX_ITEMS_PER_ORDER: 50,
  MAX_QUANTITY_PER_ITEM: 99,
  MAX_NOTES_LENGTH: 200,
  MAX_GUEST_NAME_LENGTH: 60,
} as const;

// ---------------------------------------------------------------------------
// Realtime client status
// ---------------------------------------------------------------------------

export type RealtimeStatus = "connecting" | "open" | "reconnecting" | "closed";
