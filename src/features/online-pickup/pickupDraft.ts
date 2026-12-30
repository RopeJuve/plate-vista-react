import type { OrderCreateItemInput } from "../../shared/realtime/protocol";
import { deviceStorage } from "../../shared/storage/deviceStorage";
import { forgetCart } from "../guest-ordering/cartStorage";
import { cartFingerprint } from "../guest-ordering/pendingOrder";

/**
 * What a guest's device remembers next to their cart for one restaurant: their name, what the
 * dishes were called, and every attempt to pay. An attempt's `clientOrderId` is what keeps a second
 * press, a reload or a way back from ordering the same thing twice. It is kept, also when the cart is
 * emptied, until the attempt is paid or can't be paid any more.
 */
export type PickupAttempt = {
  clientOrderId: string;
  /** The items and name it was made for: anything else is another order, and needs another id. */
  fingerprint: string;
  /** When it was made, in ms. */
  startedAt: number;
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
    const stored = JSON.parse(deviceStorage.get(draftKey(slug)) || "{}") as Partial<PickupDraft> | null;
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
  deviceStorage.set(draftKey(slug), JSON.stringify({ ...loadDraft(slug), ...change }));

export const saveGuestName = (slug: string, guestName: string) => changeDraft(slug, { guestName });

export const saveTitles = (slug: string, titles: Record<string, string>) => changeDraft(slug, { titles });

/** Far beyond the 30 minutes a payment page works: what became of an attempt this old no longer matters to a new cart. */
const ATTEMPT_LIFE_MS = 4 * 60 * 60_000;

/** Starting over: an emptied cart takes the name with it. What was sent lately stays known, as it may still be paid. */
export const forgetDraft = (slug: string) =>
  changeDraft(slug, {
    guestName: "",
    titles: {},
    attempts: loadDraft(slug).attempts.filter(({ startedAt }) => Date.now() - startedAt < ATTEMPT_LIFE_MS),
  });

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
 * The attempt to send for this cart: the one made for it before, else a new one. An attempt that is over
 * has to be forgotten first, as its id can't be used again.
 */
export const attemptFor = (slug: string, items: OrderCreateItemInput[], guestName: string): PickupAttempt => {
  const fingerprint = orderFingerprint(items, guestName);
  const before = loadDraft(slug).attempts.find((attempt) => attempt.fingerprint === fingerprint);
  return keepAsLatest(slug, before ?? { clientOrderId: crypto.randomUUID(), startedAt: Date.now(), fingerprint });
};

/** What was sent from this device for anything but this cart, the latest first. */
export const otherAttempts = (slug: string, items: OrderCreateItemInput[], guestName: string): PickupAttempt[] => {
  const fingerprint = orderFingerprint(items, guestName);
  return loadDraft(slug)
    .attempts.filter((attempt) => attempt.fingerprint !== fingerprint)
    .reverse();
};

export const rememberPickup = (slug: string, attempt: PickupAttempt, pickupToken: string) =>
  keepAsLatest(slug, { ...attempt, pickupToken });

/** It is over, and can't be paid any more. */
export const forgetAttempt = (slug: string, clientOrderId: string) =>
  changeDraft(slug, {
    attempts: loadDraft(slug).attempts.filter((attempt) => attempt.clientOrderId !== clientOrderId),
  });

/** The same, for a Pickup found over on its own page. */
export const forgetEndedPickup = (slug: string, pickupToken: string) =>
  changeDraft(slug, { attempts: loadDraft(slug).attempts.filter((attempt) => attempt.pickupToken !== pickupToken) });

/** The Pickup the cart was sent as last, when the server has said so. */
export const latestPickupToken = (slug: string) => loadDraft(slug).attempts.slice(-1)[0]?.pickupToken;

/** Empties the cart that was paid for as this Pickup. */
export const settlePaidCart = (slug: string, pickupToken: string) => {
  forgetCart(pickupCartId(slug, lastPaidToken(slug)));
  deviceStorage.set(draftKey(slug), JSON.stringify({ ...emptyDraft(), lastPaid: pickupToken }));
};

/**
 * Empties the cart once its payment is confirmed. Only when this Pickup is the last thing the cart was
 * sent as: opening an old Pickup's page must not touch the cart being filled now.
 */
export const forgetPaidCart = (slug: string, pickupToken: string) => {
  if (latestPickupToken(slug) === pickupToken) {
    settlePaidCart(slug, pickupToken);
  }
};
