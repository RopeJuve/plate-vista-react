import { describe, expect, it } from "vitest";
import { unpaidBill } from "../../../mocks/fixtures/bill";
import { sumCents } from "../../../shared/money/formatCents";
import type { Order } from "../../../shared/realtime/protocol";
import { billSlip } from "../billSlip";

const [order] = unpaidBill.orders;
const [soup, wine] = order.items;

const secondRound: Order = {
  ...order,
  _id: "order-2",
  items: [{ ...wine, quantity: 2, lineTotalCents: 1500, notes: "Cold, please" }],
  tickets: [{ station: "bar", status: "pending", cancelReason: "" }],
  totalCents: 1500,
};

describe("the slip of a table's bill", () => {
  it("says whose it is, and adds up what was ordered more than once", () => {
    expect(billSlip({ orders: [order, secondRound] }, 4)).toEqual({
      owner: "Table 4",
      lines: [
        { title: "Tomato soup", quantity: 2, notes: "", lineTotalCents: 1300 },
        { title: "House red", quantity: 3, notes: "", lineTotalCents: 2250 },
      ],
    });
  });

  it("keeps a Menu Item apart that got another price in between", () => {
    const dearer = { ...secondRound, items: [{ ...wine, unitPriceCents: 800, lineTotalCents: 800 }] };

    expect(billSlip({ orders: [order, dearer] }, 4).lines.map(({ lineTotalCents }) => lineTotalCents)).toEqual([
      1300, 750, 800,
    ]);
  });

  it("leaves out what was cancelled, so that it adds up to what is paid", () => {
    const foodCancelled: Order = {
      ...order,
      tickets: [
        { station: "kitchen", status: "cancelled", cancelReason: "Sold out" },
        { station: "bar", status: "served", cancelReason: "" },
      ],
      totalCents: 750,
    };
    const wholeCancelled: Order = { ...secondRound, _id: "order-3", status: "cancelled" };
    const { lines } = billSlip({ orders: [foodCancelled, wholeCancelled] }, 4);

    expect(lines.map(({ title }) => title)).toEqual(["House red"]);
    expect(sumCents(lines.map(({ lineTotalCents }) => lineTotalCents))).toBe(foodCancelled.totalCents);
    expect(lines).not.toContainEqual(expect.objectContaining({ title: soup.title }));
  });

  it("does without a table number this phone doesn't know", () => {
    expect(billSlip({ orders: [order] }, 0).owner).toBe("Your table");
  });
});
