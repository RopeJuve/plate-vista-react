import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Full-stack end-to-end tests: this app against the real Plate Vista API, not the mock server.
 *
 * The API runs from a checkout of RopeJuve/plate-vista-api (`PLATE_VISTA_API_DIR`, default
 * `../plate-vista-api`) with `npm run e2e:server`: the real REST and WebSocket server on an
 * in-memory database, with only Stripe and the TSE faked. It sets up a restaurant with
 * `E2E_TABLES` tables (default 6) and describes it at `/__e2e/fixture`.
 *
 *   npm run test:e2e:fullstack
 */
const apiPort = 5199;
const appPort = 4174;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const appUrl = `http://127.0.0.1:${appPort}`;
const apiDir = path.resolve(process.env.PLATE_VISTA_API_DIR ?? "../plate-vista-api");

export default defineConfig({
  testDir: "./e2e-fullstack",
  fullyParallel: false,
  workers: 1,
  timeout: 10 * 60_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: appUrl,
    // The screens and phones are in the restaurant, in Germany, wherever the test runs.
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "npm run e2e:server",
      cwd: apiDir,
      // Answers 503 until the restaurant is set up.
      url: `${apiUrl}/__e2e/fixture`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: "pipe",
      env: {
        E2E_PORT: String(apiPort),
        E2E_GUEST_APP_URL: appUrl,
        E2E_TABLES: process.env.E2E_TABLES ?? "6",
      },
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${appPort} --strictPort`,
      url: appUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_DEVELOPMENT_URL: `${apiUrl}/api/v1`,
        VITE_DEVELOPMENT_WS_URL: `ws://127.0.0.1:${apiPort}/ws`,
        VITE_PLATE_VISTA_URL: appUrl,
        // Stripe's fields can't run in a test browser; their stand-in pays on the API's test server.
        VITE_FAKE_PAYMENT_FIELDS: "true",
        // Guests pay in the app, as they do with our own Checkout switched on.
        VITE_CHECKOUT: "in_app",
      },
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
