import { http, HttpResponse } from "msw";
import type { CheckoutKind, RunningCheckout, StripeFields } from "../../features/checkout/types";
import type {
  PickupAvailability,
  PickupCancellation,
  PickupCheckout,
  PickupStatus,
  StartPickupBody,
} from "../../features/online-pickup/types";
import {
  cancelPickupErrors,
  imbissMenu,
  pickupErrors,
  startPickupErrors,
  type PublicMenuItem,
} from "../fixtures/onlinePickup";
import { LIMITS, type OrderStatus, type Station } from "../../shared/realtime/protocol";
import { apiPaths } from "./paths";
import { abandoned, awaitingPayment, moved, paid, refunded } from "./pickupStatus";

/** How long the API keeps a checkout open. */
const CHECKOUT_MINUTES = 30;

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

type MockPickup = {
  pickupToken: string;
  totalCents: number;
  expiresAt: string;
  /** Stays what the Pickup was started with. */
  checkout: CheckoutKind;
  /** FINISHED: the guest has paid, and Stripe has not reported it yet. */
  state: keyof typeof STRIPE_STATE;
  /** The time to pay has run out, and nobody has asked Stripe yet how it ended. */
  timeUp: boolean;
  /** What the guest's page is told. */
  status: PickupStatus;
};

type MockRestaurant = {
  menu?: PublicMenuItem[];
  /** Why it takes no online Pickups; null when it does. */
  reason?: string | null;
  /** With RESTAURANT_CLOSED. */
  nextOpensAt?: string | null;
};

const refuse = ({ status, body }: { status: number; body: object }) => HttpResponse.json(body, { status });

const STRIPE_STATE = {
  UNPAID: "open",
  FINISHED: "confirming",
  PROCESSING: "confirming",
  PAID: "paid",
  CLOSED: "over",
} as const;

const stripeFieldsOf = (pickupToken: string): StripeFields => ({
  clientSecret: `cs_test_${pickupToken}_secret_mock`,
  stripeAccountId: "acct_mock",
  publishableKey: "pk_test_mock",
});

const wrongFields = ({ clientOrderId, guestName, items, checkout }: Partial<StartPickupBody>) => {
  const fields: Record<string, string> = {};
  const name = guestName?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/.test(clientOrderId ?? "")) fields.clientOrderId = "clientOrderId must be a UUID";
  if (!items?.length) fields.items = "must contain at least 1 item";
  if (!name) fields.guestName = "guestName is required";
  if (name.length > LIMITS.MAX_GUEST_NAME_LENGTH) fields.guestName = `must be at most ${LIMITS.MAX_GUEST_NAME_LENGTH} characters`;
  if (checkout && !["hosted", "in_app"].includes(checkout)) fields.checkout = "must be hosted or in_app";
  return fields;
};

/**
 * A restaurant that takes online Pickups, by the contract: it prices the cart itself, and one
 * `clientOrderId` is one Pickup however often it is sent. The returned controls play the parts the
 * guest does not see: a price change, an item selling out, Stripe reporting the payment.
 */
export const mockPickupRestaurant = ({ menu = imbissMenu, reason = null, nextOpensAt = null }: MockRestaurant = {}) => {
  let items = menu.map((item) => ({ ...item }));
  let unavailable = reason;
  let opensAt = nextOpensAt;
  const pickups = new Map<string, MockPickup>();
  const starts: StartPickupBody[] = [];

  const payableOn = ({ pickupToken, checkout, expiresAt }: MockPickup, request: Request, slug: string) => ({
    // A `VITE_USE_MOCKS` dev run never leaves for Stripe's page: it comes straight back as if paid.
    url: `${globalThis.location?.origin ?? new URL(request.url).origin}/r/${slug}/pickup/${pickupToken}${
      checkout === "in_app" ? "/checkout" : "?payment=return"
    }`,
    expiresAt,
  });

  const checkout = (pickup: MockPickup, request: Request, slug: string, wanted?: CheckoutKind): PickupCheckout => {
    const { pickupToken, totalCents } = pickup;
    const paidAlready = pickup.state === "PAID";
    const stripeFields = !paidAlready && pickup.checkout === "in_app" ? stripeFieldsOf(pickupToken) : null;
    return {
      pickupToken,
      totalCents,
      ...(paidAlready
        ? { paid: true, url: null, expiresAt: null }
        : { paid: false, ...payableOn(pickup, request, slug) }),
      // Only for a client that knows of the choice.
      ...(wanted === "in_app" && { stripeFields }),
    } as PickupCheckout;
  };

  let lastNumber = 46;

  const byToken = (pickupToken: unknown) => [...pickups.values()].find((pickup) => pickup.pickupToken === pickupToken);

  const change = (pickupToken: string, next: (pickup: MockPickup) => Partial<MockPickup>) => {
    const pickup = byToken(pickupToken);
    if (pickup) Object.assign(pickup, next(pickup));
  };

  /** Stripe reported the payment, or was asked about it: only now the Pickup has a number. */
  const recordPayment = (pickupToken: string) =>
    change(pickupToken, ({ status }) => ({ state: "PAID", status: paid(status, (lastNumber += 1)) }));

  const abandon = (pickupToken: string) =>
    change(pickupToken, ({ status }) => ({ state: "CLOSED", status: abandoned(status) }));

  const create = (body: StartPickupBody): MockPickup => {
    const status = awaitingPayment(body, items);
    const pickup: MockPickup = {
      pickupToken: crypto.randomUUID().replace(/-/g, ""),
      totalCents: status.totalCents,
      expiresAt: inMinutes(CHECKOUT_MINUTES),
      checkout: body.checkout ?? "hosted",
      state: "UNPAID",
      timeUp: false,
      status,
    };
    pickups.set(body.clientOrderId, pickup);
    return pickup;
  };

  const handlers = [
    http.get(apiPaths.publicMenu, () => HttpResponse.json(items)),
    http.get(apiPaths.pickupAvailability, () =>
      HttpResponse.json<PickupAvailability>({
        available: !unavailable,
        reason: unavailable,
        nextOpensAt: unavailable === "RESTAURANT_CLOSED" ? opensAt : null,
      })
    ),
    http.post(apiPaths.startPickup, async ({ params, request }) => {
      const body = (await request.json()) as StartPickupBody;
      starts.push(body);
      const slug = String(params.slug);
      const fields = wrongFields(body);
      if (Object.keys(fields).length) {
        return refuse({
          status: 400,
          body: { code: "VALIDATION", message: Object.values(fields)[0], details: { fields } },
        });
      }
      const started = pickups.get(body.clientOrderId);
      if (started) {
        if (started.state === "FINISHED") {
          recordPayment(started.pickupToken);
        }
        if (started.state === "UNPAID" && started.timeUp) {
          abandon(started.pickupToken);
        }
        if (started.state === "CLOSED") {
          return refuse(startPickupErrors.sessionClosed);
        }
        return started.state === "PROCESSING"
          ? refuse(startPickupErrors.stillPaying)
          : HttpResponse.json(checkout(started, request, slug, body.checkout));
      }
      if (unavailable) {
        return refuse({
          status: 409,
          body: {
            code: unavailable,
            message: "Not available",
            ...(unavailable === "RESTAURANT_CLOSED" && { details: { nextOpensAt: opensAt } }),
          },
        });
      }
      const productIds = body.items
        .map((line) => line.productId)
        .filter((id) => !items.find((item) => item._id === id)?.inStock);
      if (productIds.length) {
        return refuse({ status: 409, body: { code: "OUT_OF_STOCK", message: "Out of stock", details: { productIds } } });
      }
      if (!awaitingPayment(body, items).totalCents) {
        return refuse(startPickupErrors.billEmpty);
      }
      return HttpResponse.json(checkout(create(body), request, slug, body.checkout), { status: 201 });
    }),
    http.get(apiPaths.pickupCheckout, ({ params, request }) => {
      const pickup = byToken(params.pickupToken);
      if (!pickup) {
        return refuse(pickupErrors.notFound);
      }
      const state = pickup.timeUp && !["PAID", "CLOSED"].includes(pickup.state) ? "expired" : STRIPE_STATE[pickup.state];
      return HttpResponse.json<RunningCheckout>(
        state === "open"
          ? {
              state,
              checkout: {
                ...payableOn(pickup, request, "pizza-eck"),
                totalCents: pickup.totalCents,
                stripeFields: pickup.checkout === "in_app" ? stripeFieldsOf(pickup.pickupToken) : null,
              },
            }
          : { state, checkout: null },
        { headers: { "Cache-Control": "no-store" } }
      );
    }),
    http.post(apiPaths.fakeStripePay, ({ params }) => {
      const pickup = byToken(String(params.checkoutId).replace("cs_test_", ""));
      if (pickup?.state !== "UNPAID" || pickup.timeUp) {
        return HttpResponse.json({ status: pickup ? "expired" : "unknown" }, { status: pickup ? 409 : 404 });
      }
      pickup.state = "FINISHED";
      return HttpResponse.json({ status: "complete" });
    }),
    http.get(apiPaths.pickupStatus, ({ params }) => {
      const pickup = byToken(params.pickupToken);
      return pickup ? HttpResponse.json<PickupStatus>(pickup.status) : refuse(pickupErrors.notFound);
    }),
    http.post(apiPaths.pickupGuestToken, ({ params }) => {
      const pickup = byToken(params.pickupToken);
      if (!pickup) {
        return refuse(pickupErrors.notFound);
      }
      return pickup.status.closedAt
        ? refuse(pickupErrors.over)
        : HttpResponse.json({ token: `guest-of-${pickup.pickupToken}` });
    }),
    http.post(apiPaths.cancelPickup, ({ params }) => {
      const pickup = byToken(params.pickupToken);
      if (!pickup) {
        return refuse(cancelPickupErrors.notFound);
      }
      if (pickup.state === "PROCESSING") {
        return refuse(cancelPickupErrors.stillPaying);
      }
      if (pickup.state === "FINISHED") {
        recordPayment(pickup.pickupToken);
      }
      if (pickup.state === "UNPAID") {
        abandon(pickup.pickupToken);
      }
      return HttpResponse.json<PickupCancellation>({
        paid: pickup.state === "PAID",
        latePaymentRefund: pickup.status.latePaymentRefund,
      });
    }),
  ];

  return {
    handlers,
    /** Every start the page sent, repeats included. */
    starts,
    /** The Pickups that exist: one per order the guest could be charged for. */
    pickups: () => [...pickups.values()],
    changeItem: (id: string, change: Partial<PublicMenuItem>) => {
      items = items.map((item) => (item._id === id ? { ...item, ...change } : item));
    },
    removeItem: (id: string) => {
      items = items.filter((item) => item._id !== id);
    },
    stopTaking: (why: string, nextOpening: string | null = null) => {
      unavailable = why;
      opensAt = nextOpening;
    },
    /** A Pickup sent from another device or an earlier visit. Answers its token. */
    place: (order: Partial<Omit<StartPickupBody, "clientOrderId">> = {}) =>
      create({
        clientOrderId: crypto.randomUUID(),
        guestName: "Mira",
        items: [{ productId: menu[0]._id, quantity: 2 }],
        ...order,
      }).pickupToken,
    markPaid: recordPayment,
    /** The guest has paid, but Stripe's word for it is still on its way. A repeat or a cancel asks Stripe. */
    finishCheckout: (pickupToken: string) => change(pickupToken, () => ({ state: "FINISHED" })),
    /** A delayed payment, such as a bank debit, that Stripe has not settled yet. */
    keepProcessing: (pickupToken: string) => change(pickupToken, () => ({ state: "PROCESSING" })),
    /** The guest has this much time left to pay, by the server's clock. */
    leaveMinutes: (pickupToken: string, minutes: number) =>
      change(pickupToken, () => ({ expiresAt: inMinutes(minutes) })),
    /** The time to pay has run out. The server calls it expired, whatever Stripe has, until a repeat or a cancel asks Stripe. */
    expire: (pickupToken: string) => change(pickupToken, () => ({ timeUp: true })),
    /** It was abandoned, its delayed payment failed, or its checkout expired. */
    close: abandon,
    /** Money arrived for a Pickup that was already over, and was given back. */
    refundLate: (pickupToken: string, amountCents: number) =>
      change(pickupToken, ({ status }) => ({
        state: "CLOSED",
        status: { ...abandoned(status), latePaymentRefund: { amountCents, refundedAt: new Date().toISOString() } },
      })),
    /** Staff moved one station's ticket, or the whole order. */
    move: (pickupToken: string, to: OrderStatus, station?: Station) =>
      change(pickupToken, ({ status }) => ({ status: moved(status, to, station) })),
    /** The owner gave all the money back. */
    refund: (pickupToken: string) => change(pickupToken, ({ status }) => ({ status: refunded(status) })),
    /** Anything else the API may answer for it. */
    changeStatus: (pickupToken: string, changed: Partial<PickupStatus>) =>
      change(pickupToken, ({ status }) => ({ status: { ...status, ...changed } })),
  };
};
