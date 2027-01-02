import type { CheckoutKind } from "../../shared/api/checkout";

type Env = Pick<ImportMetaEnv, "VITE_CHECKOUT">;

/**
 * Which Checkout the app asks for when a guest starts to pay: `VITE_CHECKOUT=in_app` for our own, and
 * Stripe's hosted page otherwise. A payment that runs already keeps the one it was started with.
 */
export const checkoutKind = (env: Env = import.meta.env): CheckoutKind =>
  env.VITE_CHECKOUT === "in_app" ? "in_app" : "hosted";
