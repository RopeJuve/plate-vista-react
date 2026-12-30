import { useEffect, useMemo, useState } from "react";
import { useCart } from "../../../contexts/CartContext";
import type { MenuRecord } from "../../guest-ordering/menu";
import { useMenu } from "../../guest-ordering/MenuProvider";
import { forgetDraft, loadDraft, saveGuestName, saveTitles } from "../pickupDraft";

/** A dish the cart still holds but the menu no longer lists. */
const goneFromMenu = (_id: string, title: string): MenuRecord => ({
  _id,
  title,
  description: "",
  priceCents: 0,
  image: "",
  category: "",
  inStock: false,
  station: "kitchen",
  popular: false,
  archived: true,
});

/**
 * The guest's name, and the dishes in their cart by id, including those that have left the menu.
 * Both survive a reload together with the cart, and go when it is emptied.
 */
export const usePickupDraft = (slug: string) => {
  const { cart } = useCart();
  const { itemsById } = useMenu();
  const [stored] = useState(() => loadDraft(slug));
  const [guestName, setGuestName] = useState(stored.guestName);
  const [titles, setTitles] = useState(stored.titles);
  const empty = cart.length === 0;

  useEffect(() => {
    setTitles((known) =>
      Object.fromEntries(cart.map(({ productId }) => [productId, itemsById[productId]?.title ?? known[productId] ?? ""]))
    );
  }, [cart, itemsById]);

  useEffect(() => {
    if (empty) {
      forgetDraft(slug);
    } else {
      saveGuestName(slug, guestName);
    }
  }, [empty, guestName, slug]);

  useEffect(() => {
    if (!empty) {
      saveTitles(slug, titles);
    }
  }, [empty, slug, titles]);

  const dishesById = useMemo<Record<string, MenuRecord | undefined>>(
    () =>
      Object.fromEntries(
        cart.map(({ productId }) => [
          productId,
          itemsById[productId] ?? (titles[productId] ? goneFromMenu(productId, titles[productId]) : undefined),
        ])
      ),
    [cart, itemsById, titles]
  );

  return { guestName, setGuestName, dishesById };
};

export type PickupDraftState = ReturnType<typeof usePickupDraft>;
