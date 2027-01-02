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

  it.each(["repeat", "cancel"])("records a payment Stripe has not reported yet on a %s", async (how) => {
    const pickups = mockOnlinePickups();
    const body = order();
    const { pickupToken } = (await start(body)).body;
    const at = `http://localhost/api/v1/pickups/${pickupToken}`;

    pickups.finishCheckout(pickupToken);
    expect(await (await fetch(at)).json()).toMatchObject({ status: "awaiting_payment" });

    const answer = how === "repeat" ? (await start(body)).body : await (await fetch(`${at}/cancel`, { method: "POST" })).json();
    expect(answer).toMatchObject({ paid: true });
    expect(await (await fetch(at)).json()).toMatchObject({ status: "pending", pickupNumber: 47 });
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

describe("the in-app Checkout of an online Pickup", () => {
  const running = async (pickupToken: string) =>
    (await fetch(`http://localhost/api/v1/pickups/${pickupToken}/checkout`)).json();

  it("is only told of to a client that asks for it, and keeps the kind it was started as", async () => {
    mockOnlinePickups();
    const hosted = await start(order());
    const inApp = { ...order(), checkout: "in_app" };
    const started = await start(inApp);

    expect(hosted.body).not.toHaveProperty("stripeFields");
    expect(started.body).toMatchObject({
      url: expect.stringMatching(new RegExp(`/r/pizza-eck/pickup/${started.body.pickupToken}/checkout$`)),
      stripeFields: { clientSecret: expect.any(String), stripeAccountId: "acct_mock", publishableKey: "pk_test_mock" },
    });
    expect((await start({ ...inApp, checkout: undefined })).body).not.toHaveProperty("stripeFields");
    expect((await running(hosted.body.pickupToken)).checkout.stripeFields).toBeNull();
  });

  it("is read from open to paid, and refuses a kind it doesn't know", async () => {
    const pickups = mockOnlinePickups();
    const { pickupToken } = (await start({ ...order(), checkout: "in_app" })).body;

    expect(await running(pickupToken)).toMatchObject({ state: "open", checkout: { totalCents: 700 } });
    pickups.finishCheckout(pickupToken);
    expect(await running(pickupToken)).toEqual({ state: "confirming", checkout: null });
    pickups.markPaid(pickupToken);
    expect(await running(pickupToken)).toEqual({ state: "paid", checkout: null });
    expect(await start({ ...order(), checkout: "embedded" })).toMatchObject({ status: 400 });
  });
});

describe("giving up an online Pickup", () => {
  const cancel = async (pickupToken: string) => {
    const response = await fetch(`http://localhost/api/v1/pickups/${pickupToken}/cancel`, { method: "POST" });
    return { status: response.status, body: await response.json() };
  };

  it("abandons it, however often it is asked, and keeps a paid one", async () => {
    const pickups = mockOnlinePickups();
    const body = order();
    const { pickupToken } = (await start(body)).body;

    expect(await cancel(pickupToken)).toEqual({ status: 200, body: { paid: false, latePaymentRefund: null } });
    expect((await cancel(pickupToken)).status).toBe(200);
    expect(await start(body)).toMatchObject({ status: 409, body: { code: "SESSION_CLOSED" } });

    const paid = (await start(order())).body.pickupToken;
    pickups.markPaid(paid);
    expect((await cancel(paid)).body).toEqual({ paid: true, latePaymentRefund: null });
  });

  it("changes nothing while the payment is processed, and knows no other token", async () => {
    const pickups = mockOnlinePickups();
    const body = order();
    const { pickupToken } = (await start(body)).body;
    pickups.keepProcessing(pickupToken);

    expect(await cancel(pickupToken)).toMatchObject({ status: 409, body: { code: "BILL_PAYING_ONLINE" } });
    expect(await start(body)).toMatchObject({ status: 409, body: { code: "BILL_PAYING_ONLINE" } });
    expect(await cancel("0".repeat(32))).toMatchObject({ status: 404, body: { code: "NOT_FOUND" } });
  });
});
