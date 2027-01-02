/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_VERCEL_API_URL?: string;
  readonly VITE_RENDER_API_URL?: string;
  readonly VITE_PLATE_VISTA_URL?: string;
  readonly VITE_WS_API_URL?: string;
  readonly VITE_DEVELOPMENT_URL?: string;
  readonly VITE_DEVELOPMENT_WS_URL?: string;
  /** `"true"` starts the msw worker in `npm run dev` (see `src/mocks/`). Ignored in builds. */
  readonly VITE_USE_MOCKS?: string;
  /** `"in_app"` lets guests pay on our own Checkout; anything else sends them to Stripe's hosted page. */
  readonly VITE_CHECKOUT?: string;
  /** `"true"` puts `src/mocks/FakePaymentFields.tsx` in the place of Stripe's fields in `npm run dev`. Ignored in builds. */
  readonly VITE_FAKE_PAYMENT_FIELDS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.jpg";
declare module "*.svg";
declare module "*.png";
declare module "*.webp";
