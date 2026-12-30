import { cardReaderHandlers } from "./cardReaders";
import { categoryHandlers } from "./categories";
import { legalHandlers } from "./legal";
import { menuImportHandlers } from "./menuImports";
import { onlinePaymentHandlers } from "./onlinePayments";
import { mockPickupRestaurant } from "./onlinePickup";
import { orderHandlers } from "./orders";
import { profileHandlers } from "./profile";
import { paymentHandlers } from "./payments";
import { receiptHandlers } from "./receipts";
import { mockRefundablePickup, refundReceiptHandlers } from "./refunds";
import { settingsHandlers } from "./restaurantSettings";
import { staffBoardHandlers } from "./staffBoard";
import { tseHandlers } from "./tse";

/** Default handlers for every endpoint in the payments contract (plate-vista-api#20). */
export const handlers = [
  // First: its public menu would otherwise be answered by the dashboard's `*/menu-items`.
  ...mockPickupRestaurant().handlers,
  ...categoryHandlers,
  ...menuImportHandlers,
  ...legalHandlers,
  ...profileHandlers,
  ...settingsHandlers(),
  ...tseHandlers,
  ...paymentHandlers,
  ...receiptHandlers,
  ...mockRefundablePickup().refundHandlers,
  ...refundReceiptHandlers,
  ...staffBoardHandlers,
  ...orderHandlers,
  ...onlinePaymentHandlers,
  ...cardReaderHandlers,
];
