import type { OrderItem } from "../../shared/realtime/protocol";

export type BillLine = Pick<OrderItem, "title" | "quantity" | "lineTotalCents">;

/** One line for each Menu Item at one price, however often the table ordered it. */
export const mergeBillLines = (items: OrderItem[]): BillLine[] => {
  const lines = new Map<string, BillLine>();
  for (const { productId, unitPriceCents, title, quantity, lineTotalCents } of items) {
    const key = `${productId}:${unitPriceCents}`;
    const line = lines.get(key) ?? { title, quantity: 0, lineTotalCents: 0 };
    line.quantity += quantity;
    line.lineTotalCents += lineTotalCents;
    lines.set(key, line);
  }
  return [...lines.values()];
};
