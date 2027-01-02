/**
 * Local protocol stand-in for the ordering E2E.
 * Speaks the REST routes the app already calls and WebSocket v2.1 acks/events, with the Pickups of 2.8.
 */
import http from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
import { pickupStatus } from "./mock-pickup-status.mjs";
import { mockRefunds } from "./mock-refunds.mjs";
import { mockTablePayments } from "./mock-table-payments.mjs";

const PORT = 5099;
const restaurant = {
  id: "",
  slug: "",
  name: "",
};
/** GET and PATCH /restaurant/settings; registration sets them from the type. */
const settings = { type: "restaurant", tablesEnabled: true, pickupEnabled: false, onlinePickupPaused: false };
const employees = new Map();
const owners = new Map();
const tables = [];
const sessions = new Map();
const orders = new Map();
const tickets = new Map();
/** refreshToken -> { payload, used } — single use, like the real API. */
const refreshTokens = new Map();
/** clientOrderId -> online Pickup checkout: one id is one Pickup, as in the API. */
const onlinePickups = new Map();
/** guest token -> sessionId, so a device that joined before gets back in. */
const guestTokens = new Map();
let sessionCounter = 0;
/** Like the API: the last pickup number given out, which goes up as Pickups are paid. */
let lastPickupNumber = 0;
const sockets = new Set();

/**
 * The one Menu Import a restaurant can have open. It is `reading` when
 * started and `ready` by the next time the dashboard asks, as if the menu
 * reader had found `importedItems` on the photos (Radler without a price)
 * and proposed `proposedCategories` for a heading the restaurant has no
 * category for. Lager is already on the menu.
 */
let importDraft = null;
const importedItems = [
  { id: "draft-item-pils", title: "Pils 0,3 l", description: null, priceCents: 380, categoryId: "cat-beer" },
  { id: "draft-item-weizen", title: "Weizen", description: "Hefeweizen vom Fass", priceCents: 520, categoryId: "cat-beer" },
  { id: "draft-item-lager", title: "Lager", description: null, priceCents: 450, categoryId: "cat-beer" },
  { id: "draft-item-radler", title: "Radler", description: null, priceCents: null, categoryId: "cat-beer" },
  { id: "draft-item-riesling", title: "Riesling 0,2 l", description: null, priceCents: 590, categoryId: "new-wein" },
].map((item) => ({ ...item, included: true }));
const proposedCategories = [{ id: "new-wein", name: "Wein", station: "bar", vatRate: "NORMAL", confirmed: false }];

/** Fault injection for the E2E only — see POST /_test/faults. */
const faults = { dropNextOrderCreate: false, failNextBoard: false, declineNextRefund: false, payBillsOnline: false };

const menu = [
  {
    _id: "item-lager",
    title: "Lager",
    description: "Cold lager",
    priceCents: 450,
    image: "",
    categoryId: "cat-beer",
    category: "beer",
    inStock: true,
    station: "bar",
    popular: false,
    archived: false,
  },
];

// Like the API: each item's category name and station come from its category.
const categories = [{ _id: "cat-beer", name: "beer", station: "bar", position: 1 }];
const initialMenu = menu.map((item) => ({ ...item }));
const withCategory = (item) => {
  const category = categories.find((entry) => entry._id === item.categoryId);
  return { ...item, category: category?.name ?? null, station: category?.station ?? "kitchen" };
};
// Like the API: titles match ignoring case and surrounding whitespace, archived
// items included; an active match is skipped by default, an archived one restored.
const titleKey = (title) => title.trim().toLowerCase();
const menuMatch = (title) => {
  const matches = menu.filter((entry) => titleKey(entry.title) === titleKey(title));
  return matches.find((entry) => !entry.archived) ?? matches[0];
};
const duplicateFor = (title) => {
  const match = menuMatch(title);
  if (!match) return null;
  return { menuItemId: match._id, archived: match.archived === true, action: match.archived ? "restore" : "skip" };
};
const menuInOrder = () =>
  menu
    .map(withCategory)
    .sort(
      (a, b) =>
        (categories.find((c) => c._id === a.categoryId)?.position ?? 99) -
          (categories.find((c) => c._id === b.categoryId)?.position ?? 99) ||
        Number(b.popular) - Number(a.popular) ||
        a.title.localeCompare(b.title)
    );


const b64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

const signToken = (payload) => `${b64url({ alg: "none", typ: "JWT" })}.${b64url(payload)}.e2e`;

const JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeJoinCode = () =>
  Array.from({ length: 4 }, () => JOIN_ALPHABET[Math.floor(Math.random() * JOIN_ALPHABET.length)]).join("");

const openSession = (table) => {
  sessionCounter += 1;
  const session = {
    _id: `session-${table._id}-${sessionCounter}`,
    tableId: table._id,
    tableNumber: table.tableNumber,
    status: "open",
    openedAt: new Date().toISOString(),
    closedAt: null,
    joinCode: makeJoinCode(),
    slug: restaurant.slug,
    qrCode: table.qrCode,
  };
  sessions.set(session._id, session);
  table.status = "occupied";
  emit("session.opened", { session });
  return session;
};

// Like the API (protocol 2.8): a Pickup is a session without a table, and its one order is held until it is paid.
const openPickup = (pickup, id) => {
  sessionCounter += 1;
  const session = {
    _id: id ?? `pickup-${sessionCounter}`,
    kind: "pickup",
    tableId: null,
    tableNumber: null,
    pickupNumber: null,
    guestName: pickup.guestName?.trim() || null,
    status: "open",
    openedAt: new Date().toISOString(),
    closedAt: null,
    joinCode: null,
  };
  sessions.set(session._id, session);
  return session;
};

const heldOrderOf = (sessionId) =>
  [...orders.values()].find((order) => order.sessionId === sessionId && order.held && order.status !== "cancelled") ?? null;

const boardSession = (session) => ({
  ...session,
  payment: session.payment ?? null,
  heldOrder: heldOrderOf(session._id),
});

const closePickup = (session) => {
  session.status = "closed";
  session.closedAt = new Date().toISOString();
  emitToStaff("session.closed", { sessionId: session._id, tableId: null });
  // Its guest hears it too, and is then sent away for good.
  emitToGuest(session, "session.closed", { sessionId: session._id, tableId: null });
  sockets.forEach((client) => client.identity.sessionId === session._id && client.close(4004, "session closed"));
};

/** The one way a held order reaches the stations: its payment is recorded, and it gets its number. */
const releasePickup = (session, order) => {
  session.pickupNumber = lastPickupNumber += 1;
  order.held = false;
  order.rev += 1;
  emitToStaff("pickup.updated", { session: boardSession(session) });
  const { id: paymentId, receiptToken, method, amountCents } = session.payment;
  const paid = { sessionId: session._id, paymentId, receiptToken, method, totalCents: amountCents };
  for (const tell of [emitToStaff, (event, data) => emitToGuest(session, event, data)]) {
    tell("order.created", { order });
    tell("bill.paid", paid);
  }
};

/** What `POST /r/:slug/pickups` tells of it. */
const checkoutAnswer = ({ pickupToken, paid, url, expiresAt, totalCents, inApp }, wanted) => ({
  pickupToken,
  paid,
  url,
  expiresAt,
  totalCents,
  // Only for a client that asked for our own Checkout.
  ...(wanted === "in_app" && { stripeFields: inApp && !paid ? stripeFieldsOf(pickupToken) : null }),
});

/** The fake of Stripe's fields in the app pays with the part before "_secret_", on /__e2e/checkout/:id/pay. */
const stripeFieldsOf = (pickupToken) => ({
  clientSecret: `cs_test_${pickupToken}_secret_e2e`,
  stripeAccountId: "acct_e2e",
  publishableKey: "pk_test_e2e",
});

/** `GET /pickups/:pickupToken/checkout`: only reads. */
const runningCheckout = ({ paid, abandoned, finished, processing, url, expiresAt, totalCents, pickupToken, inApp }) => {
  if (paid || abandoned) {
    return { state: paid ? "paid" : "over", checkout: null };
  }
  if (finished || processing) {
    return { state: "confirming", checkout: null };
  }
  const stripeFields = inApp ? stripeFieldsOf(pickupToken) : null;
  return { state: "open", checkout: { url, expiresAt, totalCents, stripeFields } };
};

const checkoutOf = (token) => [...onlinePickups.values()].find(({ pickupToken }) => pickupToken === token);

/**
 * Like the API: a repeated start and a cancel ask Stripe how the checkout stands. One the guest has paid
 * is recorded, also before Stripe tells of it. Answers whether the payment is still processed.
 */
const askStripe = (checkout) => {
  if (checkout.finished && !checkout.paid) {
    recordOnlinePayment(checkout);
  }
  return Boolean(checkout.processing && !checkout.paid);
};

const STILL_PROCESSING = { code: "BILL_PAYING_ONLINE", message: "The payment for this pickup is still being processed" };

/** Stripe's word for an online Pickup arrives: staff see it from here on. */
const recordOnlinePayment = (checkout) => {
  const session = openPickup(checkout.placed, checkout.sessionId);
  const order = newOrder(checkout.placed, session._id, null, true);
  session.payment = {
    id: randomUUID(),
    sessionId: session._id,
    method: "ONLINE",
    amountCents: order.totalCents,
    paidAt: new Date().toISOString(),
    receiptToken: randomUUID(),
    signature: { status: "SIGNED" },
  };
  Object.assign(checkout, { paid: true, url: null, expiresAt: null });
  releasePickup(session, order);
};

const issueTokens = (payload) => {
  const refreshToken = randomUUID();
  refreshTokens.set(refreshToken, { payload, used: false });
  return {
    tokenType: "Bearer",
    accessToken: signToken(payload),
    expiresIn: 3600,
    refreshToken,
  };
};

const sessionTotal = (sessionId) =>
  [...orders.values()]
    .filter((order) => order.sessionId === sessionId && order.status !== "cancelled")
    .reduce((sum, order) => sum + order.totalCents, 0);

const readToken = (req) => {
  const header = req.headers.authorization || "";
  const raw = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!raw) {
    return null;
  }
  const part = raw.split(".")[1];
  if (!part) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

const sendJson = (res, status, body, extraHeaders = {}) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type, x-restaurant-id",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Expose-Headers": "Authorization",
    ...extraHeaders,
  });
  res.end(payload);
};

const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
  });

const board = () => ({
  // Protocol 2.4: each open session says whether its bill is paid.
  sessions: [...sessions.values()]
    .filter(isSeated)
    .map(boardSession),
  orders: [...orders.values()].filter((order) => !order.held && sessions.get(order.sessionId)?.status !== "closed"),
  recentlyClosed: [...sessions.values()]
    .filter((session) => session.status === "closed" && (session.kind !== "pickup" || session.pickupNumber))
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt))
    .map(({ joinCode: _joinCode, ...session }) => ({ ...session, totalCents: sessionTotal(session._id) })),
  tables: tables.map((table) => ({
    _id: table._id,
    tableNumber: table.tableNumber,
    capacity: table.capacity,
    status: table.status,
    qrCode: table.qrCode,
  })),
});

const broadcast = (message, filter) => {
  const raw = JSON.stringify(message);
  sockets.forEach((client) => {
    if (client.readyState !== 1) {
      return;
    }
    if (filter && !filter(client)) {
      return;
    }
    client.send(raw);
  });
};

const emit = (event, data) => broadcast({ type: "event", event, data });
const emitToStaff = (event, data) => broadcast({ type: "event", event, data }, (client) => !client.identity.sessionId);
const emitToGuest = (session, event, data) =>
  broadcast({ type: "event", event, data }, (client) => client.identity.sessionId === session._id);

// Like the API: one ticket per station the order has items for, and the order
// is as far along as its slowest ticket.
const STATIONS = ["kitchen", "bar"];
const LIFECYCLE = ["pending", "accepted", "preparing", "ready", "served"];
const ticketsFor = (items) =>
  STATIONS.filter((station) => items.some((item) => item.station === station)).map((station) => ({
    station,
    status: "pending",
    cancelReason: "",
  }));
const slowest = (tickets) =>
  tickets.reduce(
    (status, ticket) => (LIFECYCLE.indexOf(ticket.status) < LIFECYCLE.indexOf(status) ? ticket.status : status),
    "served"
  );

const orderItems = (lines) =>
  (lines || []).map((line) => {
    const found = menu.find((item) => item._id === line.productId);
    const product = found && withCategory(found);
    const quantity = Number(line.quantity) || 0;
    const unitPriceCents = product?.priceCents ?? 0;
    return {
      productId: line.productId,
      title: product?.title || "Item",
      unitPriceCents,
      quantity,
      lineTotalCents: unitPriceCents * quantity,
      notes: typeof line.notes === "string" ? line.notes : "",
      station: product?.station || "kitchen",
      category: product?.category || "Other",
    };
  });

const costsNothing = (items) => orderItems(items).every((item) => item.lineTotalCents === 0);

const newOrder = (payload, sessionId, tableId, held) => {
  const items = orderItems(payload.items);
  const now = new Date().toISOString();
  const order = {
    _id: `order-${randomUUID()}`,
    restaurantId: restaurant.id,
    sessionId,
    tableId,
    clientOrderId: payload.clientOrderId,
    status: "pending",
    held,
    rev: 1,
    tickets: ticketsFor(items),
    items,
    totalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
    createdAt: now,
    updatedAt: now,
  };
  orders.set(order._id, order);
  return order;
};

const buildOrder = (payload, identity) => {
  const existing = [...orders.values()].find((order) => order.clientOrderId === payload.clientOrderId);
  if (existing) {
    return existing;
  }
  if (payload.pickup) {
    const session = openPickup(payload.pickup);
    const order = newOrder(payload, session._id, null, true);
    emitToStaff("session.opened", { session: boardSession(session) });
    return order;
  }
  const session = identity.sessionId ? sessions.get(identity.sessionId) : null;
  const tableId = payload.tableId || session?.tableId || identity.tableId;
  const table = tables.find((item) => item._id === tableId);
  let active =
    session || [...sessions.values()].find((item) => item.tableId === tableId && isSeated(item));
  if (!active && table) {
    active = openSession(table);
  }
  const order = newOrder(payload, active?._id || identity.sessionId || "", tableId || "", false);
  emit("order.created", { order });
  return order;
};

const refunds = mockRefunds({ sessions, orders, faults, restaurant, emitToStaff, emitToGuest, closePickup });
const tablePayments = mockTablePayments({ sessions, faults, sessionTotal, emitToStaff, emitToGuest, port: PORT });
/** Open, or frozen while someone pays it online. */
const isSeated = ({ status }) => status === "open" || status === "paying";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }
  if (path === "/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  // Stands in for Stripe Checkout: the amount, paying, and the ways back to the app.
  if (path.startsWith("/stripe/")) {
    if (req.method === "POST" && tablePayments.confirm(path.slice("/stripe/".length))) {
      sendJson(res, 200, {});
      return;
    }
    const checkout =
      [...onlinePickups.values()].find(({ pickupToken }) => path.endsWith(pickupToken)) ??
      tablePayments.hosted(path.slice("/stripe/".length));
    const page = url.searchParams.get("page");
    // Stripe tells the server in its own time: a spec posts here once the payment is to be confirmed.
    if (checkout && req.method === "POST") {
      if (!checkout.paid) {
        recordOnlinePayment(checkout);
      }
      sendJson(res, 200, {});
      return;
    }
    if (checkout && (url.searchParams.has("pay") || url.searchParams.has("debit"))) {
      checkout[url.searchParams.has("pay") ? "finished" : "processing"] = true;
      res.writeHead(302, { Location: `${page}?payment=return` });
      res.end();
      return;
    }
    res.writeHead(checkout ? 200 : 404, { "Content-Type": "text/html" });
    res.end(
      `<h1>Mock Checkout</h1><p>${checkout?.totalCents} cents</p><a href="${page}?payment=cancelled">Go back</a> <a href="${path}?page=${encodeURIComponent(page)}&amp;pay">Pay</a> <a href="${path}?page=${encodeURIComponent(page)}&amp;debit">Bank debit</a>`
    );
    return;
  }

  // The same for our own Checkout, as on the API's full-stack test server. Stripe's word comes later here too.
  const payInApp = req.method === "POST" && path.match(/^\/__e2e\/checkout\/cs_test_(\w+)\/pay$/);
  if (payInApp) {
    const tableAnswer = tablePayments.payInApp(payInApp[1]);
    if (tableAnswer) {
      sendJson(res, ...tableAnswer);
      return;
    }
    const checkout = checkoutOf(payInApp[1]);
    const open = checkout && runningCheckout(checkout).state === "open";
    if (open) {
      checkout.finished = true;
    }
    sendJson(res, open ? 200 : 409, { status: open ? "complete" : "expired" });
    return;
  }

  const route = path.replace(/^\/api\/v1/, "") || "/";
  const body = ["POST", "PUT", "PATCH"].includes(req.method || "") ? await readBody(req) : {};

  if (req.method === "POST" && route === "/auth/register") {
    // One restaurant at a time: this mock has a single global scope where the
    // real API scopes by restaurantId, so a new registration starts clean and
    // specs sharing the server do not inherit each other's tables and orders.
    employees.clear();
    tables.length = 0;
    sessions.clear();
    orders.clear();
    onlinePickups.clear();
    refreshTokens.clear();
    guestTokens.clear();
    lastPickupNumber = 0;
    faults.dropNextOrderCreate = false;
    faults.failNextBoard = false;
    faults.declineNextRefund = false;
    faults.payBillsOnline = false;
    refunds.reset();
    tablePayments.reset();
    menu.splice(0, menu.length, ...initialMenu.map((item) => ({ ...item })));
    categories.length = 1;
    importDraft = null;
    restaurant.id = "rest-1";
    restaurant.slug = String(body.slug || "harbor");
    restaurant.name = String(body.restaurantName || "Restaurant");
    settings.type = body.type === "imbiss" ? "imbiss" : "restaurant";
    settings.tablesEnabled = settings.type === "restaurant";
    settings.pickupEnabled = settings.type === "imbiss";
    settings.onlinePickupPaused = false;
    const tokens = issueTokens({
      position: "admin",
      role: "admin",
      id: "owner",
      employee: body.ownerName,
      slug: restaurant.slug,
      restaurantId: restaurant.id,
    });
    owners.clear();
    owners.set(String(body.email).toLowerCase(), {
      employee: body.employee,
      email: body.email,
      password: body.password,
      position: "owner",
    });
    sendJson(res, 200, {
      message: "Registered",
      ...tokens,
      position: "admin",
      slug: restaurant.slug,
      restaurantId: restaurant.id,
    });
    return;
  }

  const refundAnswer = refunds.answer({ method: req.method, route, body, user: readToken(req) });
  if (refundAnswer) {
    sendJson(res, ...refundAnswer);
    return;
  }

  const onlinePaymentAnswer = tablePayments.answer({
    method: req.method,
    route,
    body,
    user: readToken(req),
    origin: req.headers.origin,
  });
  if (onlinePaymentAnswer) {
    sendJson(res, ...onlinePaymentAnswer);
    return;
  }

  if (req.method === "GET" && route === "/restaurant/settings") {
    sendJson(res, 200, settings);
    return;
  }

  if (req.method === "PATCH" && route === "/restaurant/settings") {
    const after = { ...settings, ...body };
    if (!after.tablesEnabled && !after.pickupEnabled) {
      const message = "Keep tables or pickup switched on";
      const fields = Object.fromEntries(
        ["tablesEnabled", "pickupEnabled"].filter((name) => body[name] === false).map((name) => [name, message])
      );
      sendJson(res, 400, { code: "VALIDATION", message, details: { fields } });
      return;
    }
    const tableInUse = [...sessions.values()].some(
      (session) => session.tableId && ["open", "paying"].includes(session.status)
    );
    if (settings.tablesEnabled && !after.tablesEnabled && tableInUse) {
      sendJson(res, 409, { code: "TABLES_IN_USE", message: "Close every open table before switching tables off" });
      return;
    }
    Object.assign(settings, after);
    sendJson(res, 200, settings);
    return;
  }

  if (req.method === "POST" && route === "/employee") {
    // Like the API: names are unique per restaurant, ignoring case.
    if (employees.has(String(body.employee).toLowerCase())) {
      sendJson(res, 409, { code: "VALIDATION", message: "An employee with this name already exists" });
      return;
    }
    employees.set(String(body.employee).toLowerCase(), {
      employee: body.employee,
      email: body.email,
      password: body.password,
      position: body.position,
    });
    sendJson(res, 201, { ok: true });
    return;
  }

  if (req.method === "GET" && route === "/employee") {
    sendJson(
      res,
      200,
      [...employees.values()].map((person, index) => ({
        _id: `emp-${index}`,
        employee: person.employee,
        email: person.email,
        position: person.position,
      }))
    );
    return;
  }

  if (req.method === "POST" && (route === "/auth/employee/login" || route === "/auth/owner/login")) {
    const person =
      route === "/auth/owner/login"
        ? owners.get(String(body.email).toLowerCase())
        : body.restaurant === restaurant.slug
          ? employees.get(String(body.employee).toLowerCase())
          : undefined;
    if (!person || person.password !== body.password) {
      sendJson(res, 401, { code: "UNAUTHORIZED", message: "Invalid credentials" });
      return;
    }
    const tokens = issueTokens({
      position: person.position,
      role: person.position,
      id: person.employee ?? "owner",
      employee: person.employee,
      slug: restaurant.slug,
      restaurantId: restaurant.id,
    });
    sendJson(
      res,
      200,
      {
        message: "Logged in successfully",
        ...tokens,
        position: person.position,
        restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug },
      },
      { Authorization: `Bearer ${tokens.accessToken}` }
    );
    return;
  }

  if (req.method === "POST" && route === "/auth/refresh") {
    if (!body.refreshToken) {
      sendJson(res, 400, { code: "VALIDATION", message: "refreshToken is required" });
      return;
    }
    const entry = refreshTokens.get(String(body.refreshToken));
    if (!entry || entry.used) {
      sendJson(res, 401, { code: "UNAUTHORIZED", message: "Unauthorized" });
      return;
    }
    entry.used = true;
    sendJson(res, 200, { message: "Refreshed", ...issueTokens(entry.payload) });
    return;
  }

  if (req.method === "POST" && route === "/auth/logout") {
    refreshTokens.delete(String(body.refreshToken));
    res.writeHead(204, { "Access-Control-Allow-Origin": "*" });
    res.end();
    return;
  }

  if (req.method === "GET" && route === "/auth/user") {
    const payload = readToken(req);
    if (!payload) {
      sendJson(res, 401, { message: "Unauthorized" });
      return;
    }
    sendJson(res, 200, {
      user: { id: payload.id, position: payload.position, role: payload.role, employee: payload.employee },
      restaurant: { slug: payload.slug || restaurant.slug },
      slug: payload.slug || restaurant.slug,
    });
    return;
  }

  if (req.method === "POST" && route.startsWith("/auth/table/")) {
    const qrCode = decodeURIComponent(route.slice("/auth/table/".length));
    const table = tables.find((item) => item.qrCode === qrCode);
    if (!table) {
      sendJson(res, 404, { message: "Table not found" });
      return;
    }
    let session = [...sessions.values()].find((item) => item.tableId === table._id && isSeated(item));
    let opened = false;
    if (!session) {
      session = openSession(table);
      opened = true;
    } else {
      const rejoin = body.guestToken && guestTokens.get(String(body.guestToken)) === session._id;
      const code = typeof body.joinCode === "string" ? body.joinCode.toUpperCase() : "";
      if (!rejoin && !code) {
        sendJson(res, 403, { code: "JOIN_CODE_REQUIRED", message: "Join code required" });
        return;
      }
      if (!rejoin && code !== session.joinCode) {
        sendJson(res, 403, { code: "JOIN_CODE_INVALID", message: "Wrong join code" });
        return;
      }
    }
    const token = signToken({
      sessionId: session._id,
      tableId: table._id,
      tableNumber: table.tableNumber,
      slug: restaurant.slug,
      nonce: randomUUID(),
    });
    guestTokens.set(token, session._id);
    sendJson(res, 200, {
      token,
      sessionId: session._id,
      joinCode: session.joinCode,
      opened,
      table: { _id: table._id, tableNumber: table.tableNumber },
    });
    return;
  }

  if (req.method === "GET" && /^\/sessions\/[^/]+\/bill$/.test(route)) {
    const sessionId = route.split("/")[2];
    const session = sessions.get(sessionId);
    const payload = readToken(req);
    if (!session || !payload || (payload.sessionId && payload.sessionId !== sessionId)) {
      sendJson(res, 404, { message: "Session not found" });
      return;
    }
    sendJson(res, 200, {
      sessionId,
      session: {
        _id: session._id,
        kind: session.kind ?? "table",
        tableId: session.tableId,
        pickupNumber: session.pickupNumber ?? null,
        guestName: session.guestName ?? null,
        status: session.status,
        openedAt: session.openedAt,
        closedAt: session.closedAt,
        refundedCents: session.refundedCents ?? 0,
      },
      orders: [...orders.values()].filter(
        (order) => order.sessionId === sessionId && order.status !== "cancelled"
      ),
      totalCents: sessionTotal(sessionId),
      payment: session.payment ?? null,
      canPayOnline: tablePayments.isPayable(session),
      // A guest's token does not see them.
      ...(!payload.sessionId && { refunds: refunds.ofBill(sessionId) }),
    });
    return;
  }

  // Payments contract (plate-vista-api#20). The TSE is taken as active.
  if (req.method === "POST" && /^\/sessions\/[^/]+\/payments$/.test(route)) {
    const sessionId = route.split("/")[2];
    const session = sessions.get(sessionId);
    if (!session) {
      sendJson(res, 404, { message: "Session not found" });
      return;
    }
    // Only a Pickup's payment is answered with its number.
    const answer = () => (session.pickupNumber ? { ...session.payment, pickupNumber: session.pickupNumber } : session.payment);
    if (session.payment) {
      if (session.payment.clientPaymentId === body.clientPaymentId) {
        sendJson(res, 200, answer());
      } else {
        sendJson(res, 409, { code: "BILL_PAID" });
      }
      return;
    }
    if (session.kind === "pickup" && session.status === "closed") {
      sendJson(res, 409, { code: "SESSION_CLOSED" });
      return;
    }
    const totalCents = sessionTotal(sessionId);
    if (totalCents === 0) {
      sendJson(res, 422, { code: "BILL_EMPTY" });
      return;
    }
    if (body.expectedTotalCents !== totalCents) {
      sendJson(res, 409, { code: "BILL_CHANGED", totalCents });
      return;
    }
    tablePayments.end(sessionId);
    session.payment = {
      id: randomUUID(),
      sessionId,
      method: body.method,
      amountCents: totalCents,
      paidAt: new Date().toISOString(),
      receiptToken: randomUUID(),
      signature: { status: "SIGNED" },
      clientPaymentId: body.clientPaymentId,
    };
    const released = heldOrderOf(sessionId);
    if (released) {
      releasePickup(session, released);
    } else {
      tablePayments.tellPaid(session);
    }
    sendJson(res, 201, answer());
    return;
  }

  if (req.method === "POST" && route === "/ws-ticket") {
    const payload = readToken(req);
    if (!payload) {
      sendJson(res, 401, { message: "Unauthorized" });
      return;
    }
    const ticket = randomUUID();
    tickets.set(ticket, payload);
    sendJson(res, 200, { ticket });
    return;
  }

  if (req.method === "GET" && route === "/table") {
    sendJson(res, 200, tables);
    return;
  }

  if (req.method === "POST" && route === "/table") {
    const tableNumber = Number(body.tableNumber);
    const capacity = Number(body.capacity);
    if (!Number.isInteger(tableNumber) || tableNumber < 1) {
      sendJson(res, 400, { message: "Enter a table number" });
      return;
    }
    if (tables.some((table) => table.tableNumber === tableNumber)) {
      sendJson(res, 409, { message: "That table number already exists" });
      return;
    }
    const table = {
      _id: `table-${tableNumber}`,
      tableNumber,
      capacity: Number.isInteger(capacity) ? capacity : 4,
      status: "vacant",
      qrCode: `qr-${tableNumber}`,
      customers: 0,
      orders: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    tables.push(table);
    sendJson(res, 201, { table });
    return;
  }

  if (req.method === "GET" && (route === "/menu-items" || /^\/r\/[^/]+\/menu-items$/.test(route))) {
    sendJson(res, 200, menuInOrder());
    return;
  }

  if (req.method === "GET" && (route === "/menu-items/category" || /^\/r\/[^/]+\/menu-items\/category$/.test(route))) {
    sendJson(res, 200, [...new Set(menuInOrder().map((item) => item.category))]);
    return;
  }

  // A restaurant without a profile of its own: guests see its legal address.
  if (req.method === "GET" && /^\/r\/[^/]+\/profile$/.test(route)) {
    sendJson(res, 200, {
      name: restaurant.name,
      logoUrl: null,
      address: { street: "Hauptstraße 1", zip: "10115", city: "Berlin" },
      openingHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
      timezone: "Europe/Berlin",
    });
    return;
  }

  // Online Pickups (docs/payments-contract.md). The guest pays on /stripe/:token above.
  const pausedReason = settings.onlinePickupPaused ? "ONLINE_PICKUP_PAUSED" : null;
  const pickupReason = settings.pickupEnabled ? pausedReason : "PICKUP_DISABLED";
  if (req.method === "GET" && /^\/r\/[^/]+\/pickup$/.test(route)) {
    sendJson(res, 200, { available: !pickupReason, reason: pickupReason, nextOpensAt: null });
    return;
  }

  const startPickup = req.method === "POST" && route.match(/^\/r\/([^/]+)\/pickups$/);
  if (startPickup) {
    const started = onlinePickups.get(body.clientOrderId);
    if (started?.abandoned) {
      sendJson(res, 409, { code: "SESSION_CLOSED", message: "This pickup was not paid in time; start a new one" });
      return;
    }
    if (started) {
      const processing = askStripe(started);
      sendJson(res, processing ? 409 : 200, processing ? STILL_PROCESSING : checkoutAnswer(started, body.checkout));
      return;
    }
    if (pickupReason) {
      sendJson(res, 409, { code: pickupReason, message: "This restaurant does not take pickup orders" });
      return;
    }
    const lines = body.items.map((line) => ({ ...line, item: menu.find((entry) => entry._id === line.productId) }));
    const productIds = lines.filter(({ item }) => !item?.inStock || item.archived).map((line) => line.productId);
    if (productIds.length) {
      sendJson(res, 409, { code: "OUT_OF_STOCK", message: "Out of stock", details: { productIds } });
      return;
    }
    const pickupToken = randomUUID().replaceAll("-", "");
    const page = `${req.headers.origin}/r/${startPickup[1]}/pickup/${pickupToken}`;
    const inApp = body.checkout === "in_app";
    const checkout = {
      pickupToken,
      paid: false,
      inApp,
      url: inApp ? `${page}/checkout` : `http://127.0.0.1:${PORT}/stripe/${pickupToken}?page=${encodeURIComponent(page)}`,
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      totalCents: lines.reduce((sum, { item, quantity }) => sum + item.priceCents * quantity, 0),
      placed: body,
      // Its session, which the board has only once it is paid.
      sessionId: `online-${pickupToken}`,
    };
    onlinePickups.set(body.clientOrderId, checkout);
    sendJson(res, 201, checkoutAnswer(checkout, body.checkout));
    return;
  }

  // Following an online Pickup (docs/payments-contract.md), by the token in its link alone.
  const followed = route.match(/^\/pickups\/([^/]+)(\/guest-token|\/checkout)?$/);
  if (followed) {
    const checkout = checkoutOf(followed[1]);
    if (!checkout) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "Not found" });
      return;
    }
    if (followed[2] === "/checkout") {
      sendJson(res, 200, runningCheckout(checkout));
      return;
    }
    if (followed[2]) {
      const over = sessions.get(checkout.sessionId)?.closedAt || checkout.abandoned;
      if (over) {
        sendJson(res, 409, { code: "SESSION_CLOSED", message: "This pickup is over" });
      } else {
        sendJson(res, 200, { token: signToken({ role: "pickup_guest", sessionId: checkout.sessionId }) });
      }
      return;
    }
    const session = sessions.get(checkout.sessionId);
    const items = orderItems(checkout.placed.items);
    const order = [...orders.values()].find((entry) => entry.sessionId === session?._id) ?? {
      items,
      tickets: ticketsFor(items),
      totalCents: checkout.totalCents,
      rev: 1,
    };
    sendJson(res, 200, pickupStatus({ checkout, session, order, refunds: refunds.ofPickup(session?._id) }));
    return;
  }

  const cancelPickup = req.method === "POST" && route.match(/^\/pickups\/([^/]+)\/cancel$/);
  if (cancelPickup) {
    const pickup = checkoutOf(cancelPickup[1]);
    if (!pickup) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "Pickup not found" });
      return;
    }
    if (askStripe(pickup)) {
      sendJson(res, 409, STILL_PROCESSING);
      return;
    }
    pickup.abandoned = !pickup.paid;
    sendJson(res, 200, { paid: pickup.paid, latePaymentRefund: null });
    return;
  }

  // Menu Import: the browser uploads to Cloudinary itself (the spec stubs it).
  if (req.method === "POST" && route === "/menu-imports/upload-signature") {
    sendJson(res, 200, {
      cloudName: "e2e",
      apiKey: "key-e2e",
      folder: `plate-vista/${restaurant.id}/imports`,
      timestamp: Math.floor(Date.now() / 1000),
      allowedFormats: "jpg,png,webp,heic,pdf,xlsx,csv",
      maxBytes: 10 * 1024 * 1024,
      signature: "signed",
    });
    return;
  }

  // Like the API: a failed draft does not block a new import.
  if (req.method === "POST" && route === "/menu-imports") {
    if (importDraft && importDraft.status !== "failed") {
      sendJson(res, 409, { code: "IMPORT_DRAFT_OPEN", message: "A menu import is already open" });
      return;
    }
    const now = new Date();
    importDraft = {
      id: `draft-${randomUUID()}`,
      status: "reading",
      sources: body.sources ?? [],
      items: [],
      proposedCategories: [],
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
    };
    sendJson(res, 202, importDraft);
    return;
  }

  if (req.method === "GET" && route === "/menu-imports/current") {
    if (!importDraft) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "No menu import is open" });
      return;
    }
    // A file named "blank…" stands for a page with no menu on it: nothing is found.
    if (importDraft.status === "reading" && importDraft.sources.some((source) => source.name?.startsWith("blank"))) {
      importDraft = { ...importDraft, status: "failed" };
    } else if (importDraft.status === "reading") {
      const items = importedItems.map((item) => ({ ...item, duplicate: duplicateFor(item.title) }));
      importDraft = { ...importDraft, status: "ready", items, proposedCategories };
    }
    sendJson(res, 200, importDraft);
    return;
  }

  if (req.method === "DELETE" && route === "/menu-imports/current") {
    importDraft = null;
    sendJson(res, 204, {});
    return;
  }

  // Like the API: one correction to an item of the ready draft, answered with the whole draft.
  const draftItem = /^\/menu-imports\/current\/items\/([^/]+)$/.exec(route);
  if (req.method === "PATCH" && draftItem) {
    if (importDraft?.status !== "ready") {
      sendJson(res, 404, { code: "NOT_FOUND", message: "No menu import is open" });
      return;
    }
    const id = decodeURIComponent(draftItem[1]);
    if (!importDraft.items.some((item) => item.id === id)) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "This item is not in the menu import" });
      return;
    }
    if ("priceCents" in body && !(Number.isInteger(body.priceCents) && body.priceCents > 0)) {
      sendJson(res, 400, { code: "VALIDATION", message: "Price must be more than 0" });
      return;
    }
    const fields = ["title", "description", "priceCents", "categoryId", "included"];
    const changes = Object.fromEntries(Object.entries(body).filter(([field]) => fields.includes(field)));
    const edited = importDraft.items.find((item) => item.id === id);
    let duplicate = edited.duplicate;
    if (typeof changes.title === "string") {
      const match = duplicateFor(changes.title);
      duplicate = match && duplicate?.menuItemId === match.menuItemId ? { ...match, action: duplicate.action } : match;
    }
    const action = body.duplicate?.action;
    if (action !== undefined) {
      const refusal = !duplicate
        ? "This item is not on the menu yet"
        : duplicate.archived && action !== "restore"
          ? "An archived item can only be restored"
          : !duplicate.archived && !["skip", "update"].includes(action)
            ? "Choose skip or update"
            : null;
      if (refusal) {
        sendJson(res, 400, { code: "VALIDATION", message: refusal });
        return;
      }
      duplicate = { ...duplicate, action };
    }
    importDraft = {
      ...importDraft,
      items: importDraft.items.map((item) => (item.id === id ? { ...item, ...changes, duplicate } : item)),
    };
    sendJson(res, 200, importDraft);
    return;
  }

  // Like the API: renames a proposed category or sets its station and VAT rate, and confirms it.
  const draftCategory = /^\/menu-imports\/current\/categories\/([^/]+)$/.exec(route);
  if (req.method === "PATCH" && draftCategory) {
    const id = decodeURIComponent(draftCategory[1]);
    if (importDraft?.status !== "ready" || !importDraft.proposedCategories.some((category) => category.id === id)) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "This category is not proposed by the menu import" });
      return;
    }
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    const taken = (category) => category.name.toLowerCase() === name.toLowerCase();
    if (name && (categories.some(taken) || importDraft.proposedCategories.some((c) => c.id !== id && taken(c)))) {
      sendJson(res, 409, { code: "VALIDATION", message: "A category with this name already exists" });
      return;
    }
    const changes = Object.fromEntries(
      Object.entries({ name, station: body.station, vatRate: body.vatRate }).filter(([, value]) => value !== undefined)
    );
    importDraft = {
      ...importDraft,
      proposedCategories: importDraft.proposedCategories.map((category) =>
        category.id === id ? { ...category, ...changes, confirmed: true } : category
      ),
    };
    sendJson(res, 200, importDraft);
    return;
  }

  // Like the API: a title already on the menu is skipped unless the owner chose
  // to update its price and description, an archived one is restored, the rest
  // are added, with the confirmed proposed categories they are in.
  if (req.method === "POST" && route === "/menu-imports/current/confirm") {
    if (importDraft?.status !== "ready") {
      sendJson(res, 409, { code: "INVALID_TRANSITION", message: "Only a ready menu import can be confirmed" });
      return;
    }
    if (importDraft.items.some((item) => item.included && item.priceCents == null)) {
      sendJson(res, 400, { code: "IMPORT_DRAFT_PRICE_MISSING", message: "Add a price to every item, or leave it out" });
      return;
    }
    const chosen = importDraft.items.filter((entry) => entry.included);
    const used = importDraft.proposedCategories.filter((category) => chosen.some((item) => item.categoryId === category.id));
    if (used.some((category) => !category.confirmed)) {
      sendJson(res, 409, {
        code: "IMPORT_DRAFT_CATEGORY_UNCONFIRMED",
        message: "Confirm the Station and VAT rate of every new category",
      });
      return;
    }
    for (const { id, name, station, vatRate } of used) {
      const position = Math.max(0, ...categories.map((entry) => entry.position)) + 1;
      categories.push({ _id: id, name, station, vatRate, position });
    }
    const counts = { added: 0, updated: 0, restored: 0, skipped: 0 };
    const touched = new Set();
    for (const item of chosen) {
      const existing = menuMatch(item.title);
      if (existing) {
        if (touched.has(existing._id)) {
          counts.skipped += 1;
        } else if (existing.archived) {
          Object.assign(existing, {
            description: item.description ?? "",
            priceCents: item.priceCents,
            categoryId: item.categoryId,
            image: null,
            inStock: true,
            popular: false,
            archived: false,
          });
          touched.add(existing._id);
          counts.restored += 1;
        } else if (item.duplicate?.action === "update" && item.duplicate.menuItemId === existing._id) {
          Object.assign(existing, { description: item.description ?? "", priceCents: item.priceCents });
          touched.add(existing._id);
          counts.updated += 1;
        } else {
          counts.skipped += 1;
        }
        continue;
      }
      const _id = `item-${randomUUID()}`;
      touched.add(_id);
      menu.push({
        _id,
        title: item.title,
        description: item.description ?? "",
        priceCents: item.priceCents,
        image: null,
        categoryId: item.categoryId,
        inStock: true,
        popular: false,
        archived: false,
      });
      counts.added += 1;
    }
    importDraft = null;
    sendJson(res, 200, counts);
    return;
  }

  // Uploads need Cloudinary, which the mock does not have.
  if (req.method === "POST" && route === "/menu-items/upload-signature") {
    sendJson(res, 503, { code: "INTERNAL", message: "Image uploads are not configured" });
    return;
  }

  if (req.method === "POST" && route === "/menu-items") {
    const item = {
      _id: `item-${randomUUID()}`,
      title: String(body.title),
      description: body.description || "",
      priceCents: Math.round(Number(body.priceCents)),
      image: body.image || null,
      categoryId: body.categoryId,
      inStock: body.inStock !== false,
      popular: Boolean(body.popular),
      archived: false,
    };
    menu.push(item);
    sendJson(res, 201, withCategory(item));
    return;
  }

  const menuItemMatch = route.match(/^\/menu-items\/([^/]+)$/);
  if (req.method === "PUT" && menuItemMatch) {
    const item = menu.find((entry) => entry._id === menuItemMatch[1]);
    if (!item) {
      sendJson(res, 404, { message: "Not found" });
      return;
    }
    Object.assign(item, body);
    sendJson(res, 200, withCategory(item));
    return;
  }

  if (req.method === "GET" && route === "/categories") {
    sendJson(res, 200, [...categories].sort((a, b) => a.position - b.position));
    return;
  }

  if (req.method === "POST" && route === "/categories") {
    const name = String(body.name || "").trim();
    if (categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      sendJson(res, 409, { code: "VALIDATION", message: "A category with this name already exists" });
      return;
    }
    const category = {
      _id: `cat-${randomUUID()}`,
      name,
      station: body.station === "bar" ? "bar" : "kitchen",
      position: Math.max(0, ...categories.map((entry) => entry.position)) + 1,
    };
    categories.push(category);
    sendJson(res, 201, category);
    return;
  }

  const categoryMatch = route.match(/^\/categories\/([^/]+)(\/move)?$/);
  if (categoryMatch) {
    const category = categories.find((entry) => entry._id === categoryMatch[1]);
    if (!category) {
      sendJson(res, 404, { message: "Not found" });
      return;
    }
    if (req.method === "PUT") {
      Object.assign(category, body.name ? { name: String(body.name).trim() } : {}, body.station ? { station: body.station } : {});
      sendJson(res, 200, category);
      return;
    }
    if (req.method === "POST" && categoryMatch[2]) {
      const ordered = [...categories].sort((a, b) => a.position - b.position);
      const index = ordered.indexOf(category);
      const other = ordered[body.direction === "up" ? index - 1 : index + 1];
      if (other) [category.position, other.position] = [other.position, category.position];
      sendJson(res, 200, [...categories].sort((a, b) => a.position - b.position));
      return;
    }
    if (req.method === "DELETE") {
      const used = menu.filter((item) => item.categoryId === category._id && !item.archived).length;
      if (used > 0) {
        sendJson(res, 409, { code: "VALIDATION", message: `Move its ${used} ${used === 1 ? "item" : "items"} to another category first` });
        return;
      }
      categories.splice(categories.indexOf(category), 1);
      res.writeHead(204, { "Access-Control-Allow-Origin": "*" }).end();
      return;
    }
  }

  if (req.method === "GET" && route === "/staff/board") {
    if (faults.failNextBoard) {
      // One cold-start style failure, as the real API can do on wake-up.
      faults.failNextBoard = false;
      sendJson(res, 503, { message: "Board unavailable" });
      return;
    }
    sendJson(res, 200, board());
    return;
  }

  if (req.method === "POST" && /^\/sessions\/[^/]+\/close$/.test(route)) {
    const sessionId = route.split("/")[2];
    const session = sessions.get(sessionId);
    if (!session) {
      sendJson(res, 404, { message: "Session not found" });
      return;
    }
    // Like the real API: an unpaid bill closes only with an owner/admin's reason.
    if (!session.payment && sessionTotal(sessionId) > 0 && !body.unpaidReason) {
      sendJson(res, 409, { code: "BILL_UNPAID" });
      return;
    }
    // A paid Pickup closes by itself, once it is handed over or refunded in full.
    if (session.kind === "pickup" && session.payment && session.status !== "closed") {
      sendJson(res, 409, {
        code: "PICKUP_IN_PROGRESS",
        message: "This pickup is paid but not handed over yet; hand it over or refund it",
      });
      return;
    }
    tablePayments.end(sessionId);
    session.status = "closed";
    session.closedAt = new Date().toISOString();
    const table = tables.find((item) => item._id === session.tableId);
    if (table) {
      table.status = "vacant";
    }
    emit("session.closed", { sessionId, tableId: session.tableId });
    sendJson(res, 200, { ok: true });
    return;
  }

  const endUnpaid = req.method === "POST" && route.match(/^\/_test\/online-payment\/([^/]+)\/(CANCELLED|EXPIRED|FAILED|STAFF_PAYMENT)$/);
  if (endUnpaid) {
    tablePayments.endUnpaid(endUnpaid[1], endUnpaid[2]);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "POST" && route === "/_test/faults") {
    faults.dropNextOrderCreate = Boolean(body.dropNextOrderCreate);
    faults.failNextBoard = Boolean(body.failNextBoard);
    faults.declineNextRefund = Boolean(body.declineNextRefund);
    faults.payBillsOnline = Boolean(body.payBillsOnline);
    sendJson(res, 200, { ...faults });
    return;
  }

  if (req.method === "GET" && route === "/orders") {
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.max(1, Number(url.searchParams.get("limit")) || 20);
    const all = [...orders.values()].filter((order) => !order.held).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = (page - 1) * limit;
    const labelled = all.slice(start, start + limit).map((order) => {
      const session = sessions.get(order.sessionId);
      return { ...order, kind: session?.kind ?? "table", pickupNumber: session?.pickupNumber ?? null };
    });
    sendJson(res, 200, { orders: labelled, total: all.length });
    return;
  }

  // Statistics over every non-cancelled order; the mock ignores date ranges.
  if (req.method === "GET" && route.startsWith("/statistics/")) {
    const sold = [...orders.values()].filter((order) => order.status !== "cancelled");
    const monthly = url.searchParams.get("group_by") === "month";
    const dateOf = (order) => order.createdAt.slice(0, monthly ? 7 : 10);
    const lines = sold.flatMap((order) => order.items.map((item) => ({ ...item, date: dateOf(order) })));
    const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
    const groupBy = (rows, keyOf) => {
      const groups = new Map();
      rows.forEach((row) => groups.set(keyOf(row), [...(groups.get(keyOf(row)) || []), row]));
      return [...groups.entries()];
    };
    const dishes = groupBy(lines, (line) => line.title)
      .map(([title, rows]) => ({
        menu_item: title,
        numSold: sum(rows, (row) => row.quantity),
        totalCents: sum(rows, (row) => row.lineTotalCents),
      }))
      .sort((a, b) => b.numSold - a.numSold);
    const totalCents = sum(sold, (order) => order.totalCents);
    const answers = {
      "/statistics/sales": { totalCents },
      "/statistics/summary": {
        ordersCount: sold.length,
        totalCents,
        averageOrderCents: sold.length ? Math.round(totalCents / sold.length) : 0,
        itemsSold: sum(lines, (line) => line.quantity),
        topItem: dishes[0] || null,
      },
      "/statistics/sales/menu-items": dishes.slice(0, Number(url.searchParams.get("limit")) || 100),
      "/statistics/orders/by-date": groupBy(sold, dateOf).map(([date, rows]) => ({
        date,
        ordersCount: rows.length,
        totalCents: sum(rows, (row) => row.totalCents),
      })),
      "/statistics/sales/categories": groupBy(lines, (line) => `${line.date}|${line.category}`).map(
        ([key, rows]) => ({
          date: key.split("|")[0],
          category: key.split("|")[1],
          numSold: sum(rows, (row) => row.quantity),
          totalCents: sum(rows, (row) => row.lineTotalCents),
        })
      ),
    };
    if (route in answers) {
      sendJson(res, 200, answers[route]);
      return;
    }
  }

  sendJson(res, 404, { message: `No mock route for ${req.method} ${route}` });
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  const ticket = url.searchParams.get("ticket");
  const version = url.searchParams.get("v");
  if (version !== "2" || !ticket || !tickets.has(ticket)) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  const identity = tickets.get(ticket);
  tickets.delete(ticket);
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.identity = identity;
    sockets.add(ws);
    ws.on("message", (raw) => {
      let message;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (message.type === "order.create") {
        if (faults.dropNextOrderCreate) {
          // Drop the connection before the order is built, so the client's
          // in-flight request fails and it must retry after reconnecting.
          faults.dropNextOrderCreate = false;
          ws.terminate();
          return;
        }
        const closed = identity.sessionId && sessions.get(identity.sessionId)?.status === "closed";
        if (closed) {
          ws.send(
            JSON.stringify({
              type: "ack",
              requestId: message.requestId,
              ok: false,
              error: { code: "SESSION_CLOSED", message: "Session is closed" },
            })
          );
          return;
        }
        const frozen = sessions.get(identity.sessionId)?.status === "paying" && "BILL_FROZEN";
        const refusal = frozen || (message.payload?.pickup
          ? (!settings.pickupEnabled && "PICKUP_DISABLED") || (costsNothing(message.payload.items) && "BILL_EMPTY")
          : message.payload?.tableId && !settings.tablesEnabled && "TABLES_DISABLED");
        if (refusal) {
          ws.send(
            JSON.stringify({ type: "ack", requestId: message.requestId, ok: false, error: { code: refusal, message: refusal } })
          );
          return;
        }
        const order = buildOrder(message.payload || {}, identity);
        ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { order } }));
        return;
      }
      // Like the API (protocol 2.6): a guest calls, staff close the call; both go to every socket.
      if (message.type === "waiter.call" || message.type === "waiter.dismiss") {
        const guest = Boolean(identity.sessionId);
        if (guest !== (message.type === "waiter.call")) {
          ws.send(
            JSON.stringify({
              type: "ack",
              requestId: message.requestId,
              ok: false,
              error: { code: "FORBIDDEN", message: "Forbidden" },
            })
          );
          return;
        }
        if (message.type === "waiter.call") {
          const session = sessions.get(identity.sessionId);
          const table = session && tables.find((entry) => entry._id === session.tableId);
          const call = {
            sessionId: identity.sessionId,
            tableId: session?.tableId || "",
            tableNumber: table?.tableNumber ?? null,
            calledAt: new Date().toISOString(),
          };
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { call } }));
          emit("waiter.called", call);
          return;
        }
        const sessionId = message.payload?.sessionId;
        ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { sessionId } }));
        emit("waiter.dismissed", { sessionId });
        return;
      }
      if (message.type === "order.status") {
        const order = orders.get(message.payload?.orderId);
        if (!order) {
          ws.send(
            JSON.stringify({
              type: "ack",
              requestId: message.requestId,
              ok: false,
              error: { code: "NOT_FOUND", message: "Order not found" },
            })
          );
          return;
        }
        if (order.held) {
          const error = { code: "BILL_UNPAID", message: "This order is not paid yet" };
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: false, error }));
          return;
        }
        const { station, status } = message.payload;
        order.tickets
          .filter((ticket) => (station ? ticket.station === station : ticket.status === order.status))
          .forEach((ticket) => {
            ticket.status = status;
          });
        order.status = slowest(order.tickets);
        order.rev += 1;
        order.updatedAt = new Date().toISOString();
        ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { order } }));
        emit("order.statusChanged", {
          orderId: order._id,
          status: order.status,
          rev: order.rev,
          tickets: order.tickets,
          totalCents: order.totalCents,
          ...(station ? { station } : {}),
        });
        const session = sessions.get(order.sessionId);
        if (session?.kind === "pickup" && order.status === "served") {
          closePickup(session);
        }
        return;
      }
      if (message.type === "order.update" || message.type === "order.cancel") {
        const order = orders.get(message.payload?.orderId);
        if (!order) {
          ws.send(
            JSON.stringify({
              type: "ack",
              requestId: message.requestId,
              ok: false,
              error: { code: "NOT_FOUND", message: "Order not found" },
            })
          );
          return;
        }
        const session = sessions.get(order.sessionId);
        if (session?.kind === "pickup" && !order.held) {
          const error = { code: "BILL_PAID", message: "This bill is paid" };
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: false, error }));
          return;
        }
        if (order.held && message.type === "order.update" && costsNothing(message.payload.items)) {
          const error = { code: "BILL_EMPTY", message: "This pickup costs nothing" };
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: false, error }));
          return;
        }
        order.rev += 1;
        order.updatedAt = new Date().toISOString();
        if (order.held) {
          if (message.type === "order.update") {
            order.items = orderItems(message.payload.items);
            order.tickets = ticketsFor(order.items);
            order.totalCents = order.items.reduce((sum, item) => sum + item.lineTotalCents, 0);
            if (message.payload.pickup) {
              session.guestName = message.payload.pickup.guestName?.trim() || null;
            }
            emitToStaff("pickup.updated", { session: boardSession(session) });
          } else {
            order.status = "cancelled";
            closePickup(session);
          }
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { order } }));
          return;
        }
        if (message.type === "order.update") {
          const quantities = new Map((message.payload.items || []).map((line) => [line.productId, line.quantity]));
          order.items.forEach((item) => {
            item.quantity = Number(quantities.get(item.productId)) || item.quantity;
            item.lineTotalCents = item.unitPriceCents * item.quantity;
          });
          order.totalCents = order.items.reduce((sum, item) => sum + item.lineTotalCents, 0);
          ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { order } }));
          emit("order.updated", { order });
          return;
        }
        // Without a station the whole order is cancelled.
        const reason = message.payload.reason || "";
        order.tickets.forEach((ticket) => {
          ticket.status = "cancelled";
          ticket.cancelReason = reason;
        });
        order.status = "cancelled";
        ws.send(JSON.stringify({ type: "ack", requestId: message.requestId, ok: true, data: { order } }));
        emit("order.statusChanged", {
          orderId: order._id,
          status: order.status,
          rev: order.rev,
          tickets: order.tickets,
          totalCents: order.totalCents,
          reason,
        });
        return;
      }
      ws.send(
        JSON.stringify({
          type: "ack",
          requestId: message.requestId,
          ok: false,
          error: { code: "INTERNAL", message: "Unsupported request" },
        })
      );
    });
    ws.on("close", () => sockets.delete(ws));
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock api listening on ${PORT}`);
});
