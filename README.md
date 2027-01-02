# Plate Vista

React frontend for the Plate Vista restaurant ordering app (React 18, Vite, Tailwind, shadcn/ui).

## Environment

Copy `.env.example` to `.env` and set:

| Variable | Purpose |
|---|---|
| `VITE_VERCEL_API_URL` | REST API origin used in production |
| `VITE_WS_API_URL` | WebSocket URL (`wss://.../ws` in production) |
| `VITE_PLATE_VISTA_URL` | Public frontend origin used in table QR codes |
| `VITE_DEVELOPMENT_URL` | Local API origin |
| `VITE_DEVELOPMENT_WS_URL` | Local WebSocket URL |
| `VITE_CHECKOUT` | Optional. Where guests pay online, for a Pickup or a table's bill: `in_app` for our own Checkout with Stripe's fields in it, anything else or nothing for Stripe's hosted page. A payment that runs is continued where it was started. Switching is a redeploy. `in_app` needs Stripe's publishable key on the API |
| `VITE_GOOGLE_MAPS_EMBED_KEY` | Optional. Google Maps Embed API key (restrict it to your domain) for the map guests can load in the footer; without it they get an "Open in Google Maps" link only |
| `VITE_IMPRINT_URL` | Optional. Plate Vista's legal notice (Impressum), linked in the guest footer |
| `VITE_PRIVACY_URL` | Optional. Plate Vista's privacy policy, linked in the guest footer |

The production build fails if the production API, WebSocket, or frontend URL is missing. Use `wss://` for the socket URL on HTTPS hosts. The API `CORS_ORIGIN` must include this frontend origin.

## Roles

- **admin** — `/admin/*` (orders, tables, employees, menu, QR codes, statistics)
- **bar** / **kitchen** — `/bar` monitoring, `/bar/table/:id` table service, `/bar/counter` counter orders (`/bar/counter/:sessionId` changes an unpaid one) and `/bar/pickup/:sessionId` one Pickup's payment, number and receipt
- **guest at a table** — `/r/:slug/t/:qrCode`, where the table's QR code leads: menu, order and bill. With `VITE_CHECKOUT=in_app` they pay the bill on `/r/:slug/t/:qrCode/checkout`, which works like a Pickup's: going back opens the bill for orders again, and opening or reloading it changes nothing. When someone else at the table or the staff settle, stop or close it meanwhile, the page hears of it live and says so. A phone that has not joined the table is led to the table's page
- **guest ordering ahead** — `/r/:slug/pickup`, public: menu, cart, name, then Stripe; one Pickup's own page is `/r/:slug/pickup/:pickupToken`, where the guest follows it live from the payment to the handover. With `VITE_CHECKOUT=in_app` they pay on `/r/:slug/pickup/:pickupToken/checkout`; going back from there, also with the browser's own button, cancels the payment, and opening or reloading it never does

Staff login is `POST /auth/employee/login`. The JWT is sent as `Authorization: Bearer <token>` on all non-public requests. Employee tokens last one hour.

## Scripts

```bash
npm ci
npm run dev
npm run lint
npm run build
```

To work on the Checkout without Stripe, run `VITE_USE_MOCKS=true VITE_CHECKOUT=in_app npm run dev`. `src/mocks/FakePaymentFields.tsx` then stands in for Stripe's fields: any email and card number pays, and `4000 0000 0000 0002` is declined. Against a real or fake API, `VITE_FAKE_PAYMENT_FIELDS=true` does the same. Only the dev server does this; a build that contained anything of `src/mocks/` fails.

CI runs `npm ci`, lint, build, and `npm audit --omit=dev --audit-level=high` on Ubuntu.

## Deployment: Netlify

The frontend is deployed only on Netlify. `netlify.toml` holds the whole setup:

- **Build:** `npm run build`, publishing `dist/`.
- **Routing:** every path is served `index.html` (status 200), so React Router handles deep links such as `/table/:n` from QR codes.
- **Headers:** Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy on every response.

Set `VITE_VERCEL_API_URL`, `VITE_WS_API_URL` and `VITE_PLATE_VISTA_URL` in the Netlify site's environment variables; the build fails without them. `VITE_VERCEL_API_URL` is the backend API origin (the API itself is hosted separately on Vercel), not a frontend deploy target.
