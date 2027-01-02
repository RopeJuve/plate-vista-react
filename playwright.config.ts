import { defineConfig, devices } from "@playwright/test";

const appUrl = "http://127.0.0.1:4173";
/** The same app with our own Checkout switched on, for `in-app-checkout.spec.ts`. */
export const inAppCheckoutUrl = "http://127.0.0.1:4175";
const apiUrl = "http://127.0.0.1:5099";

const app = (url: string, env: Record<string, string> = {}) => ({
  command: `npm run dev -- --host 127.0.0.1 --port ${new URL(url).port} --strictPort`,
  url,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
  env: {
    VITE_DEVELOPMENT_URL: `${apiUrl}/api/v1`,
    VITE_DEVELOPMENT_WS_URL: "ws://127.0.0.1:5099/ws",
    VITE_PLATE_VISTA_URL: url,
    // Stripe's fields can't run in a test browser.
    VITE_FAKE_PAYMENT_FIELDS: "true",
    ...env,
  },
});

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: appUrl,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node e2e/mock-server.mjs",
      url: `${apiUrl}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    app(appUrl),
    app(inAppCheckoutUrl, { VITE_CHECKOUT: "in_app" }),
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
