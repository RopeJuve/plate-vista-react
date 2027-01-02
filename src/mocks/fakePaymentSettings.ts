/** What `FakePaymentFields` plays, besides paying with the card a test types in. */
export type FakePaymentSettings = {
  /** `fail`: Stripe's fields don't load. `never`: nothing is heard of them. */
  load?: "fail" | "never";
  /** The phone has this wallet, such as "Apple Pay". */
  wallet?: string;
};

/** In the browser's storage, so that a browser test can set it too, before the page loads. */
export const FAKE_PAYMENT_SETTINGS = "fake-payment-fields";

export const fakePaymentSettings = (): FakePaymentSettings =>
  JSON.parse(localStorage.getItem(FAKE_PAYMENT_SETTINGS) ?? "{}") as FakePaymentSettings;

export const setFakePayment = (settings: FakePaymentSettings) =>
  localStorage.setItem(FAKE_PAYMENT_SETTINGS, JSON.stringify(settings));

/** Stripe's own test number for a card that is declined. Any other number pays. */
export const DECLINED_CARD = "4000 0000 0000 0002";
export const GOOD_CARD = "4242 4242 4242 4242";
