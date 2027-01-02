import { createRef } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PaymentFieldsHandle, PaymentReport } from "../paymentReport";
import StripePaymentFields from "../StripePaymentFields";

/** What the page makes of Stripe's library, with that library replaced: the real one can't run here. */
vi.unmock("../StripePaymentFields");

const stripe = vi.hoisted(() => ({
  loadStripe: vi.fn(),
  confirm: vi.fn(),
  state: {} as Record<string, unknown>,
  elements: {} as Record<string, Record<string, (event?: unknown) => void>>,
  provider: {} as { options?: unknown },
}));

vi.mock("@stripe/stripe-js/pure", () => ({ loadStripe: stripe.loadStripe }));
vi.mock("@stripe/react-stripe-js/checkout", () => {
  const element = (name: string) =>
    function Element(props: Record<string, () => void>) {
      stripe.elements[name] = props;
      return <div data-testid={name} />;
    };
  return {
    CheckoutElementsProvider: ({ options, children }: { options: unknown; children: React.ReactNode }) => {
      stripe.provider.options = options;
      return children;
    },
    useCheckoutElements: () => stripe.state,
    ExpressCheckoutElement: element("wallets"),
    ContactDetailsElement: element("email"),
    PaymentElement: element("methods"),
  };
});

const fields = { clientSecret: "cs_1_secret_1", stripeAccountId: "acct_1", publishableKey: "pk_1" };

const session = (change: Record<string, unknown> = {}) => ({
  type: "success",
  checkout: {
    currency: "eur",
    minorUnitsAmountDivisor: 100,
    total: { total: { minorUnitsAmount: 900, amount: "€9.00" } },
    status: { type: "open" },
    canConfirm: true,
    confirm: stripe.confirm,
    ...change,
  },
});

const show = () => {
  const reports: PaymentReport[] = [];
  const onReport = (report: PaymentReport) => void reports.push(report);
  const handle = createRef<PaymentFieldsHandle>();
  const page = () => <StripePaymentFields ref={handle} fields={fields} totalCents={900} onReport={onReport} />;
  const view = render(page());
  return { reports, handle, view, update: () => view.rerender(page()) };
};

beforeEach(() => {
  vi.useFakeTimers();
  stripe.loadStripe.mockResolvedValue({});
  stripe.state = session();
  stripe.elements = {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("loads Stripe for the restaurant's own account, in the app's language", () => {
  show();

  expect(stripe.loadStripe).toHaveBeenCalledExactlyOnceWith("pk_1", { stripeAccount: "acct_1", locale: "en" });
  expect(stripe.provider.options).toMatchObject({ clientSecret: "cs_1_secret_1" });
});

it("reports when the guest can fill in the fields, and when they can pay", () => {
  stripe.state = session({ canConfirm: false });
  const { reports, update } = show();
  act(() => stripe.elements.methods.onReady());
  stripe.state = session();
  update();

  expect(reports).toEqual([{ type: "canPay", canPay: false }, { type: "ready" }, { type: "canPay", canPay: true }]);
});

it.each([
  ["it went through", { type: "success", session: {} }, { type: "complete" }],
  [
    "the card was declined",
    { type: "error", error: { code: "paymentFailed", message: "Your card was declined." } },
    { type: "failed", message: "Your card was declined." },
  ],
])("pays without leaving the page where it can, and reports that %s", async (_, result, report) => {
  stripe.confirm.mockResolvedValue(result);
  const { reports, handle } = show();
  await act(async () => handle.current?.pay());

  expect(stripe.confirm).toHaveBeenCalledExactlyOnceWith({ redirect: "if_required" });
  expect(reports.slice(-2)).toEqual([{ type: "paying" }, report]);
});

it("keeps what Stripe throws from the guest", async () => {
  stripe.confirm.mockRejectedValue(new Error("You must read total.total.amount"));
  const { reports, handle } = show();
  await act(async () => handle.current?.pay());

  expect(reports.slice(-1)[0]).toEqual({ type: "failed", message: "" });
});

it("pays with a wallet, whose buttons take no room until the phone has one", async () => {
  stripe.confirm.mockResolvedValue({ type: "success", session: {} });
  const { view } = show();
  const room = view.getByTestId("wallets").parentElement;
  expect(room).toHaveClass("h-0", "invisible");

  act(() => stripe.elements.wallets.onAvailablePaymentMethodsChange({ paymentMethods: { applePay: { available: true } } }));
  expect(room).not.toHaveClass("h-0");
  const event = { expressPaymentType: "apple_pay" };
  await act(async () => stripe.elements.wallets.onConfirm(event));

  expect(stripe.confirm).toHaveBeenCalledWith({ redirect: "if_required", expressCheckoutConfirmEvent: event });
});

it.each([
  ["another total", { total: { total: { minorUnitsAmount: 950, amount: "€9.50" } } }],
  ["another currency", { currency: "chf" }],
])("doesn't take a payment of %s than the page shows", (_, change) => {
  stripe.state = session(change);

  expect(show().reports).toContainEqual({ type: "loadFailed" });
});

it("reports fields that don't load, or that nothing is heard of", () => {
  stripe.state = { type: "error", error: { message: "Failed to load Stripe.js" } };
  expect(show().reports).toContainEqual({ type: "loadFailed" });

  stripe.state = { type: "loading" };
  const { reports } = show();
  expect(reports).not.toContainEqual({ type: "loadFailed" });
  act(() => void vi.advanceTimersByTime(20_000));
  expect(reports).toContainEqual({ type: "loadFailed" });
});

it("reports a payment that ended while the page was open", () => {
  const { reports, update } = show();
  stripe.state = session({ status: { type: "expired" } });
  update();

  expect(reports.slice(-1)[0]).toEqual({ type: "expired" });
});
