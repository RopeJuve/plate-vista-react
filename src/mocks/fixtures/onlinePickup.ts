import type { StartPickupErrorBody } from "../../features/online-pickup/types";

const item = (
  id: string,
  title: string,
  category: string,
  priceCents: number,
  description = "",
  extra: { inStock?: boolean; popular?: boolean } = {}
) => ({
  _id: id,
  title,
  description,
  priceCents,
  image: null as string | null,
  category,
  station: category === "Drinks" ? "bar" : "kitchen",
  inStock: true,
  popular: false,
  ...extra,
});

/** `GET /r/:slug/menu-items` of a pizza-by-the-slice counter; the Calzone is sold out. */
export const imbissMenu = [
  item("665f1c2ab1e4a70012a40001", "Margherita slice", "Pizza", 350, "Tomato, mozzarella, basil", { popular: true }),
  item("665f1c2ab1e4a70012a40002", "Salami slice", "Pizza", 420, "Spicy salami from Calabria, mozzarella, oregano"),
  item("665f1c2ab1e4a70012a40003", "Calzone", "Pizza", 790, "Ham, mushrooms, ricotta", { inStock: false }),
  item("665f1c2ab1e4a70012a40004", "Mixed salad", "Salads", 550, "Leaves, cucumber, tomato, olives"),
  item("665f1c2ab1e4a70012a40005", "Lemonade", "Drinks", 320, "Homemade, 0.4 l"),
];

export type PublicMenuItem = (typeof imbissMenu)[number];

const error = (status: number, body: StartPickupErrorBody) => ({ status, body });

/** The refusals of `POST /r/:slug/pickups`, for `mockStartPickupResponse(status, body)`. */
export const startPickupErrors = {
  pickupDisabled: error(409, {
    code: "PICKUP_DISABLED",
    message: "This restaurant does not take pickup orders",
  }),
  onlinePaymentUnavailable: error(409, {
    code: "ONLINE_PAYMENT_UNAVAILABLE",
    message: "This restaurant cannot take online payments right now",
  }),
  paused: error(409, {
    code: "ONLINE_PICKUP_PAUSED",
    message: "This restaurant has paused online orders for now",
  }),
  /** Next open on Monday 11 January 2027 at 11:00 in Berlin. */
  closed: error(409, {
    code: "RESTAURANT_CLOSED",
    message: "This restaurant is closed right now",
    details: { nextOpensAt: "2027-01-11T10:00:00.000Z" },
  }),
  sessionClosed: error(409, {
    code: "SESSION_CLOSED",
    message: "This pickup was not paid in time; start a new one",
  }),
  billEmpty: error(422, { code: "BILL_EMPTY", message: "There is nothing to pay for" }),
  providerError: error(502, {
    code: "PAYMENT_PROVIDER_ERROR",
    message: "The payment provider could not start the online payment",
  }),
  /** Only for `checkout: "in_app"`. */
  stripeNotConfigured: error(503, {
    code: "STRIPE_NOT_CONFIGURED",
    message: "Online payments are not configured on this server",
  }),
  rateLimited: error(429, {
    code: "RATE_LIMITED",
    message: "Too many orders were started from here, please try again later",
    details: { retryAfterMs: 280_000 },
  }),
  stillPaying: error(409, {
    code: "BILL_PAYING_ONLINE",
    message: "The payment for this pickup is still being processed",
  }),
};

/** The refusals of `POST /pickups/:pickupToken/cancel`, for `mockCancelPickupResponse(status, body)`. */
export const cancelPickupErrors = {
  notFound: error(404, { code: "NOT_FOUND", message: "Pickup not found" }),
  stillPaying: startPickupErrors.stillPaying,
  rateLimited: error(429, { code: "RATE_LIMITED", message: "Too many requests" }),
  providerError: error(502, {
    code: "PAYMENT_PROVIDER_ERROR",
    message: "The payment provider could not be asked about this pickup",
  }),
};

/** The refusals of `/pickups/:pickupToken`. */
export const pickupErrors = {
  notFound: { status: 404, body: { code: "NOT_FOUND", message: "Not found" } },
  over: { status: 409, body: { code: "SESSION_CLOSED", message: "This pickup is over" } },
};
