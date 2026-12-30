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

export const saveCart = (cartId: string, items: CartLine[]) =>
  deviceStorage.set(storageKey(cartId), JSON.stringify({ items, expiresAt: Date.now() + CART_TTL_MS }));
