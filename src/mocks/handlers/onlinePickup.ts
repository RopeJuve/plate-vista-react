import { http, HttpResponse } from "msw";
import {
  MAX_GUEST_NAME,
  type LatePaymentRefund,
  type PickupAvailability,
  type PickupCancellation,
  type PickupCheckout,
  type StartPickupBody,
} from "../../features/online-pickup/types";
import { cancelPickupErrors, imbissMenu, startPickupErrors, type PublicMenuItem } from "../fixtures/onlinePickup";
import { apiPaths } from "./paths";

/** How long the API keeps a checkout open. */
const CHECKOUT_MINUTES = 30;

type MockPickup = {
  pickupToken: string;
  totalCents: number;
  state: "UNPAID" | "PROCESSING" | "PAID" | "CLOSED";
  latePaymentRefund: LatePaymentRefund | null;
};

type MockRestaurant = {
  menu?: PublicMenuItem[];
  /** Why it takes no online Pickups; null when it does. */
  reason?: string | null;
  /** With RESTAURANT_CLOSED. */
  nextOpensAt?: string | null;
};

const refuse = ({ status, body }: { status: number; body: object }) => HttpResponse.json(body, { status });

const wrongFields = ({ clientOrderId, guestName, items }: Partial<StartPickupBody>) => {
  const fields: Record<string, string> = {};
  const name = guestName?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/.test(clientOrderId ?? "")) fields.clientOrderId = "clientOrderId must be a UUID";
  if (!items?.length) fields.items = "must contain at least 1 item";
  if (!name) fields.guestName = "guestName is required";
  if (name.length > MAX_GUEST_NAME) fields.guestName = `must be at most ${MAX_GUEST_NAME} characters`;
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

  const checkout = ({ pickupToken, totalCents, state }: MockPickup, request: Request, slug: string): PickupCheckout =>
    state === "PAID"
      ? { pickupToken, totalCents, paid: true, url: null, expiresAt: null }
      : {
          pickupToken,
          totalCents,
          paid: false,
          // A `VITE_USE_MOCKS` dev run never leaves for Stripe: it comes straight back as if paid.
          url: `${globalThis.location?.origin ?? new URL(request.url).origin}/r/${slug}/pickup/${pickupToken}?payment=return`,
          expiresAt: new Date(Date.now() + CHECKOUT_MINUTES * 60_000).toISOString(),
        };

  const byToken = (pickupToken: string) => [...pickups.values()].find((pickup) => pickup.pickupToken === pickupToken);

  const change = (pickupToken: string, next: Partial<MockPickup>) => Object.assign(byToken(pickupToken) ?? {}, next);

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
        if (started.state === "CLOSED") {
          return refuse(startPickupErrors.sessionClosed);
        }
        return started.state === "PROCESSING"
          ? refuse(startPickupErrors.stillPaying)
          : HttpResponse.json(checkout(started, request, slug));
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
      const totalCents = body.items.reduce(
        (sum, line) => sum + (items.find((item) => item._id === line.productId)?.priceCents ?? 0) * line.quantity,
        0
      );
      if (!totalCents) {
        return refuse(startPickupErrors.billEmpty);
      }
      const pickup: MockPickup = {
        pickupToken: crypto.randomUUID().replace(/-/g, ""),
        totalCents,
        state: "UNPAID",
        latePaymentRefund: null,
      };
      pickups.set(body.clientOrderId, pickup);
      return HttpResponse.json(checkout(pickup, request, slug), { status: 201 });
    }),
    http.post(apiPaths.cancelPickup, ({ params }) => {
      const pickup = byToken(String(params.pickupToken));
      if (!pickup) {
        return refuse(cancelPickupErrors.notFound);
      }
      if (pickup.state === "PROCESSING") {
        return refuse(cancelPickupErrors.stillPaying);
      }
      if (pickup.state === "UNPAID") {
        pickup.state = "CLOSED";
      }
      return HttpResponse.json<PickupCancellation>({
        paid: pickup.state === "PAID",
        latePaymentRefund: pickup.latePaymentRefund,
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
    /** Stripe reported the payment. */
    markPaid: (pickupToken: string) => change(pickupToken, { state: "PAID" }),
    /** A delayed payment, such as a bank debit, that Stripe has not settled yet. */
    keepProcessing: (pickupToken: string) => change(pickupToken, { state: "PROCESSING" }),
    /** It was abandoned, or its checkout expired. */
    close: (pickupToken: string) => change(pickupToken, { state: "CLOSED" }),
    /** Money arrived for a Pickup that was already over, and was given back. */
    refundLate: (pickupToken: string, amountCents: number) =>
      change(pickupToken, {
        state: "CLOSED",
        latePaymentRefund: { amountCents, refundedAt: new Date().toISOString() },
      }),
  };
};
