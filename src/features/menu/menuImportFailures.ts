/** What the dashboard says when a menu import fails, and what the owner can do about it. */
export const IMPORT_FAILED_MESSAGES = {
  /** The draft came back `failed`: the API read the files but found no menu items in them. */
  noItems: "We couldn’t find any menu items in these files.",
  /** `409 IMPORT_DRAFT_OPEN` */
  draftOpen: "A menu import is already open. Finish or discard it before you start a new one.",
  /** `429` */
  dailyLimit: "You have reached today’s limit for menu imports. Try again tomorrow, or add items by hand.",
  /** `503` */
  unavailable: "Menu import is unavailable right now. Add items by hand, or try again later.",
} as const;

const BY_STATUS: Partial<Record<number, string>> = {
  409: IMPORT_FAILED_MESSAGES.draftOpen,
  429: IMPORT_FAILED_MESSAGES.dailyLimit,
  503: IMPORT_FAILED_MESSAGES.unavailable,
};

/** The dashboard's own message for an HTTP status that refuses to start an import, or null to use the API's. */
export const startImportFailure = (status: number | undefined) => (status && BY_STATUS[status]) || null;
