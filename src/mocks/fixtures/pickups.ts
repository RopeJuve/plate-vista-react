import type { RecordedPayment } from "../../shared/api/payments";
import type { BoardSession, Order, OrderItem, SessionBill, StaffBoard, Ticket } from "../../shared/realtime/protocol";

export const PICKUP_ID = "pickup-1";
export const PICKUP_ORDER_ID = "pickup-order-1";

const items: OrderItem[] = [
  {
    productId: "dish-margherita",
    title: "Margherita slice",
    unitPriceCents: 450,
    quantity: 2,
    lineTotalCents: 900,
    notes: "no basil",
    station: "kitchen",
    vatRate: "REDUCED_1",
  },
  {
    productId: "drink-spezi",
    title: "Spezi",
    unitPriceCents: 300,
    quantity: 1,
    lineTotalCents: 300,
    notes: "",
    station: "bar",
    vatRate: "NORMAL",
  },
];

/** The menu the Pickups' lines come from. */
export const pickupMenu = [
  { _id: "dish-margherita", title: "Margherita slice", priceCents: 450, category: "Pizza", station: "kitchen" },
  { _id: "dish-salami", title: "Salami slice", priceCents: 500, category: "Pizza", station: "kitchen" },
  { _id: "drink-spezi", title: "Spezi", priceCents: 300, category: "Drinks", station: "bar" },
].map((item) => ({ ...item, description: "", image: null, inStock: true, popular: false, archived: false }));

const tickets = (status: Ticket["status"]): Ticket[] => [
  { station: "kitchen", status, cancelReason: "" },
  { station: "bar", status, cancelReason: "" },
];

/** Entered at the counter and not paid: no station has a ticket for it. */
export const heldOrder: Order = {
  _id: PICKUP_ORDER_ID,
  restaurantId: "restaurant-1",
  sessionId: PICKUP_ID,
  tableId: null,
  clientOrderId: "client-pickup-1",
  status: "pending",
  held: true,
  rev: 1,
  tickets: tickets("pending"),
  items,
  totalCents: 1200,
  createdAt: "2026-11-07T18:35:00.000Z",
  updatedAt: "2026-11-07T18:35:00.000Z",
};

/** The Pickup of `heldOrder`, as the board and `session.opened` show it. */
export const waitingPickup: BoardSession = {
  _id: PICKUP_ID,
  kind: "pickup",
  tableId: null,
  tableNumber: null,
  pickupNumber: null,
  guestName: "Ada",
  status: "open",
  openedAt: "2026-11-07T18:35:00.000Z",
  closedAt: null,
  joinCode: null,
  payment: null,
  heldOrder,
};

/** What `POST /sessions/:id/payments` answers for it: the payment and the number to tell the guest. */
export const pickupPayment: RecordedPayment = {
  id: "pickup-payment-1",
  sessionId: PICKUP_ID,
  method: "CASH",
  amountCents: 1200,
  paidAt: "2026-11-07T18:40:00.000Z",
  receiptToken: "pickup-receipt-1",
  signature: { status: "PENDING" },
  pickupNumber: 47,
};

const { pickupNumber, ...payment } = pickupPayment;

/** The same Pickup once paid: it has its number and its order is on the stations' screens. */
export const paidPickup: BoardSession = { ...waitingPickup, pickupNumber, payment, heldOrder: null };

export const releasedOrder = (status: Order["status"] = "pending"): Order => ({
  ...heldOrder,
  held: false,
  rev: 2,
  status,
  tickets: tickets(status),
});

const billSession = ({ joinCode: _code, payment: _payment, heldOrder: _held, ...session }: BoardSession) => session;

export const waitingPickupBill: SessionBill = {
  sessionId: PICKUP_ID,
  session: billSession(waitingPickup),
  orders: [heldOrder],
  totalCents: 1200,
  payment: null,
  canPayOnline: false,
};

export const paidPickupBill: SessionBill = {
  ...waitingPickupBill,
  session: billSession(paidPickup),
  orders: [releasedOrder()],
  payment,
};

/** The bill of a Pickup nobody paid for: its order was discarded. */
export const discardedPickupBill: SessionBill = {
  ...waitingPickupBill,
  session: { ...waitingPickupBill.session, status: "closed", closedAt: "2026-11-07T18:50:00.000Z" },
  orders: [],
  totalCents: 0,
};

const emptyBoard: StaffBoard = { sessions: [], orders: [], tables: [], recentlyClosed: [] };

/** `GET /staff/board` of an Imbiss, by what its one Pickup is at. */
export const pickupBoards = {
  none: emptyBoard,
  waiting: { ...emptyBoard, sessions: [waitingPickup] },
  placed: { ...emptyBoard, sessions: [paidPickup], orders: [releasedOrder()] },
  ready: { ...emptyBoard, sessions: [paidPickup], orders: [releasedOrder("ready")] },
} satisfies Record<string, StaffBoard>;
