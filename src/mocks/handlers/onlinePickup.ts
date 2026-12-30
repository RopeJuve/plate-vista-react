import { http, HttpResponse } from "msw";
import {
  MAX_GUEST_NAME,
  type PickupAvailability,
  type PickupCheckout,
  type StartPickupBody,
} from "../../features/online-pickup/types";
import { imbissMenu, startPickupErrors, type PublicMenuItem } from "../fixtures/onlinePickup";
import { apiPaths } from "./paths";

/** How long the API keeps a checkout open. */
const CHECKOUT_MINUTES = 30;

type MockPickup = { pickupToken: string; totalCents: number; state: "UNPAID" | "PAID" | "CLOSED" };

type MockRestaurant = {
  menu?: PublicMenuItem[];
  /** Why it takes no online Pickups; null when it does. */
  reason?: string | null;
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
export const mockPickupRestaurant = ({ menu = imbissMenu, reason = null }: MockRestaurant = {}) => {
  let items = menu.map((item) => ({ ...item }));
  let unavailable = reason;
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

  const setState = (pickupToken: string, state: MockPickup["state"]) =>
    pickups.forEach((pickup) => {
      if (pickup.pickupToken === pickupToken) pickup.state = state;
    });

  const handlers = [
    http.get(apiPaths.publicMenu, () => HttpResponse.json(items)),
    http.get(apiPaths.pickupAvailability, () =>
      HttpResponse.json<PickupAvailability>({ available: !unavailable, reason: unavailable })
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
        return started.state === "CLOSED"
          ? refuse(startPickupErrors.sessionClosed)
          : HttpResponse.json(checkout(started, request, slug));
      }
      if (unavailable) {
        return refuse({ status: 409, body: { code: unavailable, message: "Not available" } });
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
      };
      pickups.set(body.clientOrderId, pickup);
      return HttpResponse.json(checkout(pickup, request, slug), { status: 201 });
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
    stopTaking: (why: string) => {
      unavailable = why;
    },
    /** Stripe reported the payment. */
    markPaid: (pickupToken: string) => setState(pickupToken, "PAID"),
    /** It was abandoned, or its checkout expired. */
    close: (pickupToken: string) => setState(pickupToken, "CLOSED"),
  };
};
