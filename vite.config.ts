import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";

/**
 * Serves msw's service worker at `/mockServiceWorker.js` during `npm run dev` only,
 * for `VITE_USE_MOCKS=true`. Nothing is copied into `public/`, so builds never ship it.
 */
const mswDevWorker = (): Plugin => ({
  name: "msw-dev-worker",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/mockServiceWorker.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript");
      res.end(fs.readFileSync(path.resolve(__dirname, "node_modules/msw/lib/mockServiceWorker.js")));
    });
  },
});

/**
 * `VITE_FAKE_PAYMENT_FIELDS=true npm run dev` shows `src/mocks/FakePaymentFields` where Stripe's fields
 * would be, and so does `VITE_USE_MOCKS=true`, as no Stripe knows the payments of the mocks. Only the dev
 * server does this: whatever a build is given, it has Stripe's own fields.
 */
const fakePaymentFields = (): Plugin => {
  let wanted = false;
  return {
    name: "fake-payment-fields",
    apply: "serve",
    enforce: "pre",
    configResolved({ env }) {
      wanted = env.VITE_FAKE_PAYMENT_FIELDS === "true" || env.VITE_USE_MOCKS === "true";
    },
    resolveId(source) {
      return wanted && source.endsWith("/StripePaymentFields")
        ? path.resolve(__dirname, "src/mocks/FakePaymentFields.tsx")
        : null;
    },
  };
};

/** Stops a build that would ship anything of `src/mocks/`, such as payment fields that take no payment. */
const noMocksInBuild = (): Plugin => ({
  name: "no-mocks-in-build",
  apply: "build",
  generateBundle(_, bundle) {
    const mocks = path.resolve(__dirname, "src/mocks") + path.sep;
    for (const chunk of Object.values(bundle)) {
      const shipped = chunk.type === "chunk" && Object.keys(chunk.modules).find((id) => path.normalize(id).startsWith(mocks));
      if (shipped) {
        this.error(`${shipped} is for development and tests, and can't be part of a build.`);
      }
    }
  },
});

export default defineConfig({
  plugins: [react(), mswDevWorker(), fakePaymentFields(), noMocksInBuild()],
  resolve: {
    // More specific aliases must come first. Linux/Netlify is case-sensitive:
    // `@/components` lives on disk as `src/Components`.
    alias: [
      {
        find: "@/components",
        replacement: path.resolve(__dirname, "./src/Components"),
      },
      {
        find: "@",
        replacement: path.resolve(__dirname, "./src"),
      },
    ],
    extensions: [".mjs", ".mts", ".ts", ".tsx", ".js", ".jsx", ".json"],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react-dom") ||
            id.includes("node_modules/react/")
          ) {
            return "react-vendor";
          }
          if (id.includes("node_modules/axios")) {
            return "axios";
          }
        },
      },
    },
  },
});
