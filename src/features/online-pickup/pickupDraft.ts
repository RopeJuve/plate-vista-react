import type { OrderCreateItemInput } from "../../shared/realtime/protocol";
import { cartFingerprint } from "../guest-ordering/pendingOrder";

/**
 * What a guest's device remembers next to their cart for one restaurant: their name, what the
 * dishes were called, and every attempt to pay. An attempt's `clientOrderId` is what keeps a second
 * press, a reload or a way back from ordering the same thing twice, so it lives as long as the cart.
 */
export type PickupAttempt = {
  clientOrderId: string;
  /** The items and name it was made for: anything else is another order, and needs another id. */
  fingerprint: string;
  /** The Pickup it became, once the server has said so. */
  pickupToken?: string;
};

export type PickupDraft = {
  guestName: string;
  /** Titles by product id, to still name a dish that has left the menu. */
  titles: Record<string, string>;
  /** The one sent last comes last. */
  attempts: PickupAttempt[];
  /** The Pickup that was paid for last on this device. The cart being filled now came after it. */
  lastPaid: string | null;
};

const emptyDraft = (): PickupDraft => ({ guestName: "", titles: {}, attempts: [], lastPaid: null });

/** The server finds a slug whatever its case, so both spellings share one cart. */
const restaurantKey = (slug: string) => slug.toLowerCase();

const draftKey = (slug: string) => `pickup:${restaurantKey(slug)}`;

/**
 * The `CartProvider` id of this restaurant's pickup cart, for the order after `lastPaid`. Each paid
 * Pickup starts another cart, so a tab still showing the paid one can't write it back as a new order.
 */
export const pickupCartId = (slug: string, lastPaid: string | null) =>
  ["pickup", restaurantKey(slug), ...(lastPaid ? [lastPaid] : [])].join(":");

export const loadDraft = (slug: string): PickupDraft => {
  try {
    const stored = JSON.parse(localStorage.getItem(draftKey(slug)) || "{}") as Partial<PickupDraft> | null;
    return {
      guestName: typeof stored?.guestName === "string" ? stored.guestName : "",
      titles: stored?.titles && typeof stored.titles === "object" ? stored.titles : {},
      attempts: Array.isArray(stored?.attempts) ? stored.attempts.filter((attempt) => attempt?.clientOrderId) : [],
      lastPaid: typeof stored?.lastPaid === "string" ? stored.lastPaid : null,
    };
  } catch {
    return emptyDraft();
  }
};

/** Changes what is stored now, not what this tab read earlier: another tab may have paid meanwhile. */
const changeDraft = (slug: string, change: Partial<PickupDraft>) =>
  localStorage.setItem(draftKey(slug), JSON.stringify({ ...loadDraft(slug), ...change }));

export const saveGuestName = (slug: string, guestName: string) => changeDraft(slug, { guestName });

export const saveTitles = (slug: string, titles: Record<string, string>) => changeDraft(slug, { titles });

/** Once the cart is empty, whatever is ordered next is a new order. */
export const forgetDraft = (slug: string) =>
  localStorage.setItem(draftKey(slug), JSON.stringify({ ...emptyDraft(), lastPaid: lastPaidToken(slug) }));

export const lastPaidToken = (slug: string) => loadDraft(slug).lastPaid;

const orderFingerprint = (items: OrderCreateItemInput[], guestName: string) =>
  // The order the dishes were tapped in does not make it another order.
  JSON.stringify([guestName, cartFingerprint([...items].sort((a, b) => a.productId.localeCompare(b.productId)))]);

/** Stores the attempt as the latest one, before it is sent: the answer may never arrive. */
const keepAsLatest = (slug: string, attempt: PickupAttempt) => {
  const others = loadDraft(slug).attempts.filter((other) => other.fingerprint !== attempt.fingerprint);
  changeDraft(slug, { attempts: [...others, attempt] });
  return attempt;
};

/**
 * The attempt to send for this cart: the one made for it before, else a new one. `ended` is an id the
 * server called over; it is replaced once, also when another tab replaced it first.
 */
export const attemptFor = (
  slug: string,
  items: OrderCreateItemInput[],
  guestName: string,
  ended?: string
): PickupAttempt => {
  const fingerprint = orderFingerprint(items, guestName);
  const before = loadDraft(slug).attempts.find((attempt) => attempt.fingerprint === fingerprint);
  return keepAsLatest(
    slug,
    before && before.clientOrderId !== ended ? before : { clientOrderId: crypto.randomUUID(), fingerprint }
  );
};

export const rememberPickup = (slug: string, attempt: PickupAttempt, pickupToken: string) =>
  keepAsLatest(slug, { ...attempt, pickupToken });

/** The Pickup the cart was sent as last, when the server has said so. */
export const latestPickupToken = (slug: string) => loadDraft(slug).attempts.slice(-1)[0]?.pickupToken;

/**
 * Empties the cart once its payment is confirmed. Only when this Pickup is the last thing the cart was
 * sent as: opening an old Pickup's page must not touch the cart being filled now.
 */
export const forgetPaidCart = (slug: string, pickupToken: string) => {
  if (latestPickupToken(slug) !== pickupToken) {
    return;
  }
  localStorage.removeItem(`cart:${pickupCartId(slug, lastPaidToken(slug))}`);
  localStorage.setItem(draftKey(slug), JSON.stringify({ ...emptyDraft(), lastPaid: pickupToken }));
};
