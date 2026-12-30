import { describe, expect, it } from "vitest";
import { imbissMenu } from "../fixtures/onlinePickup";
import { mockOnlinePickups } from "../overrides";

const API = "http://localhost/api/v1/r/pizza-eck";
const [margherita, , calzone] = imbissMenu;

const start = async (body: object) => {
  const response = await fetch(`${API}/pickups`, { method: "POST", body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
};

const order = (clientOrderId: string = crypto.randomUUID()) => ({
  clientOrderId,
  guestName: "Mira",
  items: [{ productId: margherita._id, quantity: 2 }],
});

describe("online Pickup handlers", () => {
  it("answers a new clientOrderId 201 and a repeat 200 with the same Pickup", async () => {
    mockOnlinePickups();
    const body = order();

    const first = await start(body);
    const again = await start(body);

    expect(first).toMatchObject({ status: 201, body: { paid: false, totalCents: 700 } });
    expect(first.body.pickupToken).toMatch(/^[0-9a-f]{32}$/);
    expect(again).toMatchObject({ status: 200, body: { pickupToken: first.body.pickupToken, url: first.body.url } });
  });

  it("answers a repeat after paying without a link, and one that ended unpaid with 409", async () => {
    const pickups = mockOnlinePickups();
    const body = order();
    const { pickupToken } = (await start(body)).body;

    pickups.markPaid(pickupToken);
    expect((await start(body)).body).toEqual({ pickupToken, paid: true, url: null, expiresAt: null, totalCents: 700 });

    pickups.close(pickupToken);
    expect(await start(body)).toMatchObject({ status: 409, body: { code: "SESSION_CLOSED" } });
  });

  it("names every unavailable item, and refuses a missing name", async () => {
    mockOnlinePickups();

    expect(await start({ ...order(), items: [{ productId: calzone._id, quantity: 1 }] })).toMatchObject({
      status: 409,
      body: { code: "OUT_OF_STOCK", details: { productIds: [calzone._id] } },
    });
    expect(await start({ ...order(), guestName: "  " })).toMatchObject({
      status: 400,
      body: { code: "VALIDATION", details: { fields: { guestName: "guestName is required" } } },
    });
  });
});
