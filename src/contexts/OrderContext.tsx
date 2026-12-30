import { createContext, useContext, useMemo, ReactNode } from "react";
import { useCartLines } from "../features/guest-ordering/hooks/useCartLines";
import type { CartLine } from "../features/guest-ordering/types";

type OrderContextValue = {
  /** The lines staff have tapped in and not sent yet. */
  pad: CartLine[];
  addLine: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setNotes: (productId: string, notes: string) => void;
  removeLine: (productId: string) => void;
  clearPad: () => void;
};

const OrderContext = createContext<OrderContextValue | undefined>(undefined);

/** The staff order pad, empty or starting from the lines of an order being edited. It lives only as long as its screen. */
export const OrderProvider = ({ initialLines, children }: { initialLines?: CartLine[]; children?: ReactNode }) => {
  const { lines: pad, addLine, setQuantity, setNotes, removeLine, clearLines } = useCartLines(initialLines);

  const value = useMemo(
    () => ({ pad, addLine, setQuantity, setNotes, removeLine, clearPad: clearLines }),
    [pad, addLine, setQuantity, setNotes, removeLine, clearLines]
  );

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
};

export const useOrder = () => {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error("useOrder must be used within OrderProvider");
  }
  return context;
};
