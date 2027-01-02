import { http, HttpResponse } from "msw";
import type { RestaurantSettings } from "../shared/restaurant-settings/restaurantSettings";
import { mockPickupRestaurant } from "./handlers/onlinePickup";
import { mockRefundablePickup } from "./handlers/refunds";
import { settingsHandlers } from "./handlers/restaurantSettings";
import { mockTableBill } from "./handlers/tableBill";
import { apiPaths, type ApiPath } from "./handlers/paths";
import { server } from "./server";

type Method = "get" | "post" | "put" | "patch" | "delete";

/**
 * Replaces one endpoint's answer for the rest of the current test
 * (`setupMsw.ts` resets handlers after each test).
 */
export const mockResponse = (method: Method, path: ApiPath, status: number, body?: unknown) => {
  server.use(
    http[method](apiPaths[path], () =>
      body === undefined ? new HttpResponse(null, { status }) : HttpResponse.json(body, { status })
    )
  );
};

/** e.g. `mockPayResponse(409, { code: "BILL_PAID" })`, or a fixture from `payResponses`. */
export const mockPayResponse = (status: number, body?: unknown) => mockResponse("post", "pay", status, body);

export const mockBillResponse = (status: number, body?: unknown) => mockResponse("get", "bill", status, body);

export const mockCloseResponse = (status: number, body?: unknown) => mockResponse("post", "close", status, body);

export const mockTseResponse = (status: number, body?: unknown) => mockResponse("get", "tse", status, body);

export const mockTseSetupResponse = (status: number, body?: unknown) =>
  mockResponse("post", "tseSetup", status, body);

export const mockLegalResponse = (status: number, body?: unknown) => mockResponse("get", "legal", status, body);

/** A restaurant with these settings (`fixtures/restaurantSettings`); it remembers changes for the rest of the test. */
export const mockRestaurantSettings = (settings: RestaurantSettings) => server.use(...settingsHandlers(settings));

export const mockSettingsResponse = (status: number, body?: unknown) =>
  mockResponse("get", "settings", status, body);

/** `(409, tablesInUseError)` while a table is still open. */
export const mockChangeSettingsResponse = (status: number, body?: unknown) =>
  mockResponse("patch", "settings", status, body);

export const mockPublicProfileResponse = (status: number, body?: unknown) =>
  mockResponse("get", "publicProfile", status, body);

/** A restaurant guests can order ahead from; the controls sell items out, report payments, and list what was started. */
export const mockOnlinePickups = (options?: Parameters<typeof mockPickupRestaurant>[0]) => {
  const restaurant = mockPickupRestaurant(options);
  server.use(...restaurant.handlers);
  return restaurant;
};

export const mockPickupAvailabilityResponse = (status: number, body?: unknown) =>
  mockResponse("get", "pickupAvailability", status, body);

/** Any of `startPickupErrors` from `fixtures/onlinePickup`. */
export const mockStartPickupResponse = (status: number, body?: unknown) =>
  mockResponse("post", "startPickup", status, body);

/** Any answer of `GET /pickups/:pickupToken` but the Pickup itself. */
export const mockPickupStatusResponse = (status: number, body?: unknown) =>
  mockResponse("get", "pickupStatus", status, body);

/** Any answer of `GET /pickups/:pickupToken/checkout` but the Checkout itself. */
export const mockPickupCheckoutResponse = (status: number, body?: unknown) =>
  mockResponse("get", "pickupCheckout", status, body);

/** Any of `cancelPickupErrors` from `fixtures/onlinePickup`. */
export const mockCancelPickupResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cancelPickup", status, body);

/** `PICKUP_ID` as a paid Pickup whose refunds are remembered; the controls decide how they end. */
export const mockRefunds = (...paid: Parameters<typeof mockRefundablePickup>) => {
  const pickup = mockRefundablePickup(...paid);
  server.use(...pickup.handlers);
  return pickup;
};

/** Any of `refundErrors` from `fixtures/refunds`. */
export const mockRefundResponse = (status: number, body?: unknown) => mockResponse("post", "refunds", status, body);

export const mockRefundsNeedingAttentionResponse = (status: number, body?: unknown) =>
  mockResponse("get", "refundsNeedingAttention", status, body);

export const mockReceiptResponse = (status: number, body?: unknown) =>
  mockResponse("get", "receipt", status, body);

export const mockCreateCategoryResponse = (status: number, body?: unknown) =>
  mockResponse("post", "categories", status, body);

export const mockUpdateCategoryResponse = (status: number, body?: unknown) =>
  mockResponse("put", "category", status, body);

export const mockStaffBoardResponse = (status: number, body?: unknown) =>
  mockResponse("get", "staffBoard", status, body);

export const mockTseFailedResponse = (status: number, body?: unknown) =>
  mockResponse("get", "tseFailed", status, body);

export const mockTseRetryResponse = (status: number, body?: unknown) =>
  mockResponse("post", "tseRetry", status, body);

/** Online payments: pair with `payoutAccounts` and `onlinePaymentErrors` from `fixtures/onlinePayments`. */
export const mockPayoutAccountResponse = (status: number, body?: unknown) =>
  mockResponse("get", "payoutAccount", status, body);

export const mockPayoutOnboardingResponse = (status: number, body?: unknown) =>
  mockResponse("post", "payoutAccount", status, body);

export const mockOnlinePaymentsSwitchResponse = (status: number, body?: unknown) =>
  mockResponse("patch", "payoutAccount", status, body);

export const mockOnlinePaymentRefundsResponse = (status: number, body?: unknown) =>
  mockResponse("get", "onlinePaymentRefunds", status, body);

export const mockStartOnlinePaymentResponse = (status: number, body?: unknown) =>
  mockResponse("post", "onlinePayment", status, body);

export const mockCancelOnlinePaymentResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cancelOnlinePayment", status, body);

/** Any answer of `GET /sessions/:id/online-payment` but the Checkout itself. */
export const mockRunningOnlinePaymentResponse = (status: number, body?: unknown) =>
  mockResponse("get", "onlinePayment", status, body);

/** A table with a bill to pay online; the controls start its payment from another phone, and play Stripe and the staff. */
export const mockTable = (options?: Parameters<typeof mockTableBill>[0]) => {
  const table = mockTableBill(options);
  server.use(...table.handlers);
  return table;
};

/** `mockReceiptTokenResponse(202, { status: "PAYING" })`, `(200, { receiptToken })` or `(404, { code: "NOT_FOUND" })`. */
export const mockReceiptTokenResponse = (status: number, body?: unknown) =>
  mockResponse("get", "receiptToken", status, body);

export const mockStartCardReaderPaymentResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cardReaderPayment", status, body);

export const mockTestCardResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cardReaderTestCard", status, body);

/** `(200, { status: "open" })`, or `(409, { code: "BILL_PAID" })` when the card already went through. */
export const mockCancelCardReaderPaymentResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cancelCardReaderPayment", status, body);

/** `(404)` when there is no FAILED attempt, or any of `cardReaderPaymentErrors`. */
export const mockRetryCardReaderPaymentResponse = (status: number, body?: unknown) =>
  mockResponse("post", "retryCardReaderPayment", status, body);

/** Card Readers: pair with `cardReaderLists` and `cardReaderErrors` from `fixtures/cardReaders`. */
export const mockCardReadersResponse = (status: number, body?: unknown) =>
  mockResponse("get", "cardReaders", status, body);

export const mockAddCardReaderResponse = (status: number, body?: unknown) =>
  mockResponse("post", "cardReaders", status, body);

export const mockAddSimulatedReaderResponse = (status: number, body?: unknown) =>
  mockResponse("post", "simulatedCardReader", status, body);

export const mockRemoveCardReaderResponse = (status: number, body?: unknown) =>
  mockResponse("delete", "cardReader", status, body);

/** Menu Import: `(200, importDrafts.ready)` from `fixtures/menuImports`, or `(404)` when none is open. */
export const mockCurrentImportResponse = (status: number, body?: unknown) =>
  mockResponse("get", "currentMenuImport", status, body);

/** `(409, { code: "IMPORT_DRAFT_OPEN", message })`, `(429, ...)` at the daily limit, `(503, ...)` or `(400, { code: "VALIDATION", ... })`. */
export const mockStartImportResponse = (status: number, body?: unknown) =>
  mockResponse("post", "menuImports", status, body);

/** `(400, { code: "VALIDATION", message, fields })` or `(409, { code: "INVALID_TRANSITION", ... })`. */
export const mockConfirmImportResponse = (status: number, body?: unknown) =>
  mockResponse("post", "confirmMenuImport", status, body);
