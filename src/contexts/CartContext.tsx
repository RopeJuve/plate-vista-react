import { createContext, useContext, useEffect, useMemo, ReactNode } from "react";
import { readCart, saveCart } from "../features/guest-ordering/cartStorage";
import { useCartLines } from "../features/guest-ordering/hooks/useCartLines";
import type { CartLine } from "../features/guest-ordering/types";

type CartContextValue = {
  cart: CartLine[];
  addLine: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setNotes: (productId: string, notes: string) => void;
  removeLine: (productId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

/** The guest's cart: the lines they are about to order, kept on the device under `cartId` (a table session, or a restaurant's pickup cart). */
export const CartProvider = ({ children, cartId }: { children?: ReactNode; cartId: string }) => {
  const { lines: cart, addLine, setQuantity, setNotes, removeLine, clearLines, replaceLines } = useCartLines(() =>
    readCart(cartId)
  );

  useEffect(() => {
    replaceLines(readCart(cartId));
  }, [replaceLines, cartId]);

  useEffect(() => {
    saveCart(cartId, cart);
  }, [cart, cartId]);

  const value = useMemo(
    () => ({ cart, addLine, setQuantity, setNotes, removeLine, clearCart: clearLines }),
    [cart, addLine, setQuantity, setNotes, removeLine, clearLines]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};
