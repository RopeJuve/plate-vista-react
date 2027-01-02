import { deviceStorage } from "../../shared/storage/deviceStorage";
import { restoreLines } from "./cartLines";
import type { CartLine } from "./types";

const CART_TTL_MS = 4 * 60 * 60 * 1000;

const storageKey = (cartId: string) => (cartId ? `cart:${cartId}` : "cart");

export const forgetCart = (cartId: string) => deviceStorage.remove(storageKey(cartId));

export const readCart = (cartId: string): CartLine[] => {
  try {
    const raw = deviceStorage.get(storageKey(cartId));
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as { expiresAt?: number; items?: unknown } | unknown[];
    if (!Array.isArray(parsed) && parsed?.expiresAt && Date.now() > parsed.expiresAt) {
      forgetCart(cartId);
      return [];
    }
    return restoreLines(Array.isArray(parsed) ? parsed : parsed.items);
  } catch {
    return [];
  }
};

const keptUntil = (cartId: string): number => {
  try {
    return Number(JSON.parse(deviceStorage.get(storageKey(cartId)) ?? "{}")?.expiresAt) || 0;
  } catch {
    return 0;
  }
};

/** Keeps the cart for a few hours, or longer when `keepCartPast` said so. */
export const saveCart = (cartId: string, items: CartLine[]) =>
  deviceStorage.set(
    storageKey(cartId),
    JSON.stringify({ items, expiresAt: Math.max(Date.now() + CART_TTL_MS, keptUntil(cartId)) })
  );

/** The cart can't be ordered before `instant` (the next opening), so it is kept for as long after that as usual. */
export const keepCartPast = (cartId: string, instant: string) => {
  const items = readCart(cartId);
  if (items.length > 0) {
    deviceStorage.set(storageKey(cartId), JSON.stringify({ items, expiresAt: Date.parse(instant) + CART_TTL_MS }));
  }
};
