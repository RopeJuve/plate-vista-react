# WebSocket protocol v2.1

Orders change only through this socket. REST reads the current board; it does not create or edit orders.

This release is **2.1**. Clients connect with `/ws?v=2`. A missing `v` defaults to `2`. An unknown version is closed with code `4000` and reason `unsupported protocol version`.

## Changelog

### 2.8 (the parts this app uses so far)

- Counter Pickups (see [Pickups](#pickups)). Staff `order.create` takes `pickup` in place of a table. `Order` gains `held`; `Session` gains `kind`, `pickupNumber` and `guestName`; `sessions` on the board and `session.opened` gain `heldOrder`. New event to the staff room: `pickup.updated`. New errors `PICKUP_DISABLED`, `TABLES_DISABLED` and, on the socket, `BILL_UNPAID`.
- Refunds of a paid Pickup, made over REST by an owner or admin. An order's items gain `refundedQuantity`, `Session` gains `refundedCents`. New events: `bill.refunded` (staff room and the session's room) and `refund.updated` (staff room only).

Releases 2.2 to 2.7 are described in the API's `src/realtime/PROTOCOL.md`; this copy has only their bill events.

### 2.1

- Documented `Order`, `Session`, and `GET /staff/board` shapes. Every order payload is produced by `serializeOrder()`.
- Duplicate `clientOrderId` is a successful replay and emits no new event.
- Errors may include `details`. Zod failures use `details.fields`. Rate limits use `RATE_LIMITED`.
- Permission matrix for guest and staff. `rev` on every order and on `order.statusChanged`.
- `session.opened` when the first order opens a session. `session.paid` is reserved and not implemented.
- Staff may create an order with only `tableId`.
- Close codes, 30s heartbeat, short-lived WebSocket tickets, full `menu.updated` items, and documented limits.

### 2.0

- Request ids, acks, and delta events. Tenant rooms. Integer cents.

## Connection

```
GET /ws?v=2&ticket=<ws-jwt>
GET /ws?v=2&token=<jwt>     # deprecated for one release; prefer ticket
```

`POST /api/v1/ws-ticket` (authenticated) returns `{ "ticket": "<jwt>", "expiresIn": 60 }`. The ticket is a JWT with `purpose: "ws"`, the same claims as the caller, and a 60 second expiry. `/ws?ticket=` accepts only tokens whose `purpose` is `"ws"`. A normal API JWT is rejected. A ticket older than 60 seconds is rejected.

`?token=` still accepts an employee or guest API JWT. Do not send long-lived tokens in the URL after clients move to tickets.

The token is an employee JWT or a guest table JWT from `POST /api/v1/auth/table/:qrCode`. Rooms are taken from that token:

- guest: `r:{restaurantId}:session:{sessionId}`
- employee: `r:{restaurantId}:staff`

The server pings every 30 seconds. A socket that misses one pong is terminated on the next sweep and removed from all rooms (about 60 seconds).

## Close codes

| Code | Meaning | Client action |
|---|---|---|
| `4000` | unsupported protocol version | stop; this client is too old or too new |
| `4001` | token expired | refresh token / re-login |
| `4003` | forbidden (bad token, wrong restaurant) | log out |
| `4004` | session closed | guest: show thank-you screen, don't reconnect |
| `4008` | too many violations (3 rate-limit hits) | wait, then reconnect |
| `1001` | server shutting down (SIGTERM) | reconnect with backoff |
| `1009` | message larger than 16 KB | shrink the payload and reconnect |

Closing a session sends `session.closed`, then closes the guest sockets of that session with `4004`. Staff sockets stay open.

## Objects

Dates are ISO-8601 strings. Money is integer cents. No Mongoose internals (`__v`, populated documents) are included.

### Order

```jsonc
{
  "_id": "string",
  "restaurantId": "string",
  "sessionId": "string",
  "tableId": "string|null",
  "clientOrderId": "string",
  "status": "pending|accepted|preparing|ready|served|cancelled",
  "held": false,
  "rev": 1,
  "items": [{
    "productId": "string",
    "title": "string",
    "unitPriceCents": 450,
    "quantity": 2,
    "lineTotalCents": 900,
    "notes": "string",
    "station": "kitchen|bar"
  }],
  "totalCents": 900,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

`rev` is an integer that starts at 1 and increments by exactly 1 on every change, in the same write. It is present on every order payload and on `order.statusChanged`. clients must ignore events with rev <= the stored rev.

`held` (2.8) is `true` while the order belongs to a Pickup that is not paid. A held order is not a ticket for any station: it appears only as a session's `heldOrder`, on its bill, and in the acks to whoever changes it.

### Session

```jsonc
{
  "_id": "string",
  "kind": "table|pickup",
  "tableId": "string|null",
  "tableNumber": 1,
  "pickupNumber": 47,
  "guestName": "string|null",
  "status": "open|paying|closed",
  "openedAt": "ISO-8601",
  "closedAt": "ISO-8601|null"
}
```

`kind` (2.8) is `table` for a table's visit; `pickup` has no table, so `tableId` and `tableNumber` are `null`.

`pickupNumber` (2.8) is a Pickup's number, `null` until it is paid and always `null` for a table. `guestName` (2.8) is the name a Pickup is for, `null` when none was given.

### GET /api/v1/staff/board

Staff snapshot of open sessions and their non-cancelled orders. Order objects are byte-identical to ack and event orders.

```jsonc
{
  "sessions": [/* Session + "joinCode": "K7QM" + "payment": {/* Payment */} | null + "heldOrder": {/* Order */} | null */],
  "orders": [/* Order — open sessions only, never a held one */],
  "tables": [{
    "_id": "string",
    "tableNumber": 1,
    "capacity": 4,
    "status": "vacant|occupied|reserved",
    "qrCode": "string"
  }]
}
```

`heldOrder` (2.8) is the order of a Pickup waiting for its payment, and `null` once it is paid and for every table. `joinCode` is `null` for a Pickup.

## Client → server

```json
{ "type": "order.create", "requestId": "uuid", "payload": { "clientOrderId": "uuid", "items": [{ "productId": "...", "quantity": 2, "notes": "" }], "tableId": "...", "sessionId": "..." } }
{ "type": "order.update", "requestId": "uuid", "payload": { "orderId": "...", "items": [{ "productId": "...", "quantity": 1 }] } }
{ "type": "order.status", "requestId": "uuid", "payload": { "orderId": "...", "status": "accepted" } }
{ "type": "order.cancel", "requestId": "uuid", "payload": { "orderId": "...", "reason": "guest left" } }
```

```json
{ "type": "order.create", "requestId": "uuid", "payload": { "clientOrderId": "uuid", "items": [], "pickup": { "guestName": "Ada" } } }
{ "type": "order.update", "requestId": "uuid", "payload": { "orderId": "...", "items": [], "pickup": { "guestName": "Ada" } } }
```

`pickup` (2.8) makes the order a Pickup; see [Pickups](#pickups).

### Permissions

| Message | Guest | Staff |
|---|---|---|
| `order.create` | own session only | yes (needs `tableId`, `sessionId` or `pickup`) |
| `order.update` | own session, `pending` only | `pending` only |
| `order.status` | `FORBIDDEN` | yes |
| `order.cancel` | own session, `pending` only | `pending` / `accepted` |

A guest is bound to the session in their token. `tableId` or `sessionId` in a guest payload is ignored. A guest acting on another session's order receives `NOT_FOUND`. Any table number in a payload is ignored for routing.

Staff `order.create` with only `tableId` joins that table's open session. If the table is vacant, the server opens a session (same unique-index protection as a guest's first order). The first order that opens a session emits `session.opened` to the staff room, then `order.created`.

Resending `order.create` with a `clientOrderId` that already exists in this restaurant returns `ok: true` with the existing order and emits no new event.

### Pickups

A Pickup (2.8) is a session without a table and with exactly one order, paid before the kitchen and bar see it.

1. **Enter.** Staff of any position send `order.create` with `pickup: {}` or `pickup: { "guestName": "Ada" }` (at most 60 characters; blank means none), and no `tableId` or `sessionId`. It opens the session and saves the order as **held**. The ack has the order with `held: true` and its `sessionId`. Staff screens get `session.opened` with `heldOrder`; there is no `order.created`. A guest sending `pickup` is `FORBIDDEN`. With pickup switched off it is `PICKUP_DISABLED`; while the server cannot take Pickups at all it is `PICKUP_UNAVAILABLE`. An order that costs nothing is `BILL_EMPTY`. Resending the same `clientOrderId` returns the same order.
2. **Change.** Until it is paid, any staff member can send `order.update`, also with `pickup: { "guestName" }` to change the name (left out: the name stays; blank: removed). Staff screens get `pickup.updated`, not `order.updated`. An edit that leaves nothing to pay for is `BILL_EMPTY`; the order stays as it was. `pickup` on any other order is `VALIDATION`.
3. **Discard.** Until it is paid, any staff member can send `order.cancel` without a `station`; no reason is needed. The session closes: staff screens get `session.closed` only. A `station` is `BILL_UNPAID`, and so is every `order.status` on a held order except `cancelled`, which discards it.
4. **Pay.** Any payment of the bill **releases** the order, once. After the commit, in this order: `pickup.updated` with the `pickupNumber` and `heldOrder: null` (staff room), `order.created` with the order, now `held: false` and with its `rev` one higher, and `bill.paid`. From here the bill is paid: no edits, no cancels.
5. **Work and hand over.** Tickets move with `order.status` as at a table, also when pickup has been switched off meanwhile. When the last ticket that is not cancelled becomes `served`, `order.statusChanged` is followed by `session.closed`.

`pickup.updated` carries the whole session as the board shows it. Clients replace the session they have, or add it when they don't have it.

Another `order.create` with a Pickup's `sessionId` is `VALIDATION` (`BILL_PAID` once it is paid): more food is a new Pickup.

## Server → requester

Exactly one ack per message, carrying the same `requestId`:

```json
{ "type": "ack", "requestId": "uuid", "ok": true, "data": { "order": {} } }
{ "type": "ack", "requestId": "uuid", "ok": false, "error": { "code": "OUT_OF_STOCK", "message": "..." } }
```

Error codes: `VALIDATION`, `NOT_FOUND`, `OUT_OF_STOCK`, `FORBIDDEN`, `INVALID_TRANSITION`, `SESSION_CLOSED`, `BILL_PAID`, `BILL_FROZEN`, `BILL_UNPAID`, `BILL_EMPTY`, `TABLES_DISABLED`, `PICKUP_DISABLED`, `PICKUP_UNAVAILABLE`, `RATE_LIMITED`, `INTERNAL`.

`TABLES_DISABLED` and `PICKUP_DISABLED` (2.8): the restaurant has that way of ordering switched off, so `order.create` opens no session. `PICKUP_UNAVAILABLE` (2.8): this server cannot take Pickups yet (its database is missing a migration); show the message. `BILL_EMPTY` (2.8): a counter Pickup costs 0 cents. `BILL_UNPAID` (2.8 on this socket): the order is held until its Pickup is paid, so none of its tickets can be moved or cancelled on its own.

`details` is optional:

```jsonc
{ "code": "OUT_OF_STOCK", "message": "Out of stock", "details": { "productIds": ["..."] } }
{ "code": "VALIDATION", "message": "...", "details": { "fields": { "items.0.quantity": "must be >= 1" } } }
{ "code": "INVALID_TRANSITION", "message": "...", "details": { "from": "ready", "to": "pending" } }
{ "code": "RATE_LIMITED", "message": "Too many messages", "details": { "retryAfterMs": 1000 } }
```

An unknown `type` is `VALIDATION`. The 11th message within 10 seconds is `RATE_LIMITED`, not `VALIDATION`. A third rate-limit violation closes the socket with `4008`. An expired token is closed with code `4001`.

## Server → room

```json
{ "type": "event", "event": "session.opened", "data": { "session": {} } }
{ "type": "event", "event": "pickup.updated", "data": { "session": { "kind": "pickup", "pickupNumber": 47, "guestName": "Ada", "joinCode": null, "payment": {}, "heldOrder": null } } }
{ "type": "event", "event": "order.created", "data": { "order": {} } }
{ "type": "event", "event": "order.updated", "data": { "order": {} } }
{ "type": "event", "event": "order.statusChanged", "data": { "orderId": "...", "status": "accepted", "rev": 2 } }
{ "type": "event", "event": "session.closed", "data": { "sessionId": "...", "tableId": "..." } }
{ "type": "event", "event": "menu.updated", "data": { "_id": "...", "title": "...", "priceCents": 450, "inStock": true, "category": "food", "archived": false } }
```

`session.paid` is reserved for a later Stripe flow and is not emitted yet.

Cancel emits `order.statusChanged` with `status: "cancelled"` (plus `reason` and `rev`). `session.opened` goes to the staff room only, and only when that order opened the session. Other order events go to that session's room and the staff room.

`menu.updated` is sent on any menu change (create, price, name, stock, archive) and carries the full item. Clients should replace the item in their menu cache.

Menu updates go to every room for the restaurant.

Status moves `pending → accepted → preparing → ready → served`. `cancelled` is allowed from `pending` or `accepted` for staff, and from `pending` only for the guest who owns the session. Adding food during a meal creates a new order (round) in the same session. A pending order can still be edited; later statuses cannot.

Money on an order is integer cents (`unitPriceCents`, `lineTotalCents`, `totalCents`), copied from the menu at creation.

### Bill events

Later releases add bill events; their payloads and the REST side are in the API's `docs/payments-contract.md`, and their types in `src/shared/realtime/protocol.ts`.

```json
{ "type": "event", "event": "bill.paid", "data": { "sessionId": "...", "paymentId": "...", "receiptToken": "...", "method": "CASH|CARD_TERMINAL|CARD_READER|ONLINE", "totalCents": 4250 } }
{ "type": "event", "event": "bill.frozen", "data": { "sessionId": "...", "expiresAt": "ISO-8601", "kind": "ONLINE|CARD_READER", "readerName": "Bar", "totalCents": 4250 } }
{ "type": "event", "event": "bill.unfrozen", "data": { "sessionId": "...", "reason": "CANCELLED|EXPIRED|STAFF_PAYMENT|FAILED" } }
{ "type": "event", "event": "bill.paymentFailed", "data": { "sessionId": "...", "tableNumber": 4, "readerName": "Bar", "amountCents": 4250, "reason": "INSUFFICIENT_FUNDS", "message": "The card was declined for insufficient funds.", "failedAt": "ISO-8601" } }
```

```json
{ "type": "event", "event": "bill.refunded", "data": { "sessionId": "...", "refundId": "...", "amountCents": 1800, "refundedCents": 1800, "receiptToken": "..." } }
{ "type": "event", "event": "refund.updated", "data": { "refund": { "id": "...", "status": "pending|done|failed", "pendingReason": "PROCESSING|INSUFFICIENT_BALANCE|UNCONFIRMED|null", "failure": { "reason": "DECLINED", "message": "...", "failedAt": "ISO-8601" }, "signature": { "status": "PENDING|SIGNED|FAILED" } } } }
```

`bill.refunded` (2.8) is sent once, when a Refund takes effect; `refundedCents` is the Session's new value. When the Pickup is still open, `order.updated` with the whole order comes before it, and `session.closed` after it if nothing is left to hand over. `refund.updated` (2.8, staff room only) carries the whole `Refund` each time it changes: pending at Stripe, done, failed (also after it was done), signed, or signing it failed. A `failed` one with a `refundedAt` stays in effect: change nothing on the order.

`bill.paid` (2.3) is sent when the bill is paid, by staff or online (2.5) or on a card reader (2.7); the bill takes no more orders or cancellations after it. `bill.frozen` (2.5) is sent when a guest starts paying online or (2.7) staff start a card reader payment: the session is `paying` and orders and cancels fail with `BILL_FROZEN` until `bill.unfrozen` or `bill.paid`. `bill.unfrozen` carries why (2.7): cancelled, expired, staff recorded a payment or closed the table, or (card readers only) the card failed. All three go to the staff room and the session's room; `kind`, `readerName`, `totalCents` and `reason` are absent from servers before 2.7.

`bill.paymentFailed` (2.7) goes to the staff room only, so the decline reason never shows on the guests' table devices. It is sent when the card is declined or the reader fails, and is always followed by `bill.unfrozen` with reason `FAILED`. `reason` is one of `DECLINED`, `INSUFFICIENT_FUNDS`, `LOST_OR_STOLEN_CARD`, `EXPIRED_CARD`, `PROCESSING_ERROR`, `CANCELLED_ON_READER`, `READER_OFFLINE`, `OTHER`; `message` is one English sentence staff can read as is. The attempt stays on the bill as `FAILED` until it is retried, a new payment is started (on any reader), it is cancelled, the bill is paid, or the table is closed.

## Limits

| Limit | Value | Error |
|---|---|---|
| Message size | 16 KB | socket closed with `1009` |
| Rate limit | 10 messages / 10 seconds per socket | ack `RATE_LIMITED` with `details.retryAfterMs` |
| Items per order | 50 | ack `VALIDATION`, `details.fields.items` |
| Quantity per item | 99 | ack `VALIDATION`, `details.fields["items.0.quantity"]` |
| Notes length | 200 characters | ack `VALIDATION`, `details.fields["items.0.notes"]` |

## Deployment

Vercel serves this Express app and does not own sockets. Render runs `src/server.js`, which listens and attaches `/ws`. A Vercel-side change that must be live calls `POST {RENDER_INTERNAL_URL}/internal/emit` with header `x-internal-secret`. Requests without that secret get `401`.
