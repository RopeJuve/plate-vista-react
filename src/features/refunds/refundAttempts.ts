import type { Refund, RefundLine } from "../../shared/api/payments";
import type { SessionBill } from "../../shared/realtime/protocol";
import { choiceProblem, chosenLines, refundChoices, type RefundDraft } from "./refundChoice";
import { refundableLines } from "./refunds";

/**
 * A refund that was sent and got no answer yet. It is kept on this device, per bill, from before it is sent
 * until the server answers for it: only the same `clientRefundId` can be sent again without refunding twice.
 */
export type RefundAttempt = {
  clientRefundId: string;
  /** As they were confirmed; the server gets their ids and quantities. */
  lines: RefundLine[];
  reason: string;
  /** Who sent it, once per request. */
  sentBy: (string | null)[];
  /** The Refunds the bill had when it was first sent. */
  knownRefundIds: string[];
};

/** What is chosen, ready to be sent; `null` when it can't be refunded like that. */
export const newAttempt = (bill: SessionBill, draft: RefundDraft, sender: string | null): RefundAttempt | null => {
  const choices = refundChoices(bill);
  const reason = draft.reason.trim();
  return reason && !choiceProblem(choices, draft.quantities)
    ? {
        clientRefundId: crypto.randomUUID(),
        lines: chosenLines(choices, draft.quantities),
        reason,
        sentBy: [sender],
        knownRefundIds: (bill.refunds ?? []).map(({ id }) => id),
      }
    : null;
};

const PREFIX = "refund-attempt:";
const storageKey = (sessionId: string) => `${PREFIX}${sessionId}`;

const listeners = new Set<() => void>();
/** What the browser refused to store; it then lasts as long as this tab. */
const unstored = new Map<string, string>();

const changed = () => listeners.forEach((listener) => listener());

export const subscribeAttempts = (listener: () => void) => {
  const onStorage = ({ key }: StorageEvent) => {
    // `null`: another tab cleared everything.
    if (key === null || key.startsWith(PREFIX)) {
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

/** The attempt as it is stored, for `useSyncExternalStore`: the same text while nothing changed. */
export const storedAttempt = (sessionId: string): string | null => {
  const key = storageKey(sessionId);
  try {
    return unstored.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const parseAttempt = (stored: string | null): RefundAttempt | null => {
  try {
    const attempt = JSON.parse(stored ?? "null") as Partial<RefundAttempt> | null;
    const complete =
      typeof attempt?.clientRefundId === "string" &&
      typeof attempt.reason === "string" &&
      Array.isArray(attempt.lines) &&
      Array.isArray(attempt.sentBy) &&
      Array.isArray(attempt.knownRefundIds);
    return complete ? (attempt as RefundAttempt) : null;
  } catch {
    return null;
  }
};

export const readAttempt = (sessionId: string) => parseAttempt(storedAttempt(sessionId));

export const keepAttempt = (sessionId: string, attempt: RefundAttempt) => {
  const key = storageKey(sessionId);
  const text = JSON.stringify(attempt);
  try {
    localStorage.setItem(key, text);
    unstored.delete(key);
  } catch {
    unstored.set(key, text);
  }
  changed();
};

/** Only the attempt that is over: another tab may have sent the next one by now. */
export const forgetAttempt = (sessionId: string, { clientRefundId }: RefundAttempt) => {
  if (readAttempt(sessionId)?.clientRefundId !== clientRefundId) {
    return;
  }
  const key = storageKey(sessionId);
  unstored.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Without storage there was nothing to remove.
  }
  changed();
};

const sameLines = (a: Pick<RefundLine, "productId" | "quantity">[], b: Pick<RefundLine, "productId" | "quantity">[]) => {
  const named = (lines: typeof a) => lines.map(({ productId, quantity }) => `${productId}:${quantity}`).sort().join();
  return named(a) === named(b);
};

/** The bill's Refunds that were not there yet when the attempt was first sent. */
export const refundsSince = (bill: SessionBill, attempt: RefundAttempt): Refund[] =>
  (bill.refunds ?? []).filter(({ id }) => !attempt.knownRefundIds.includes(id));

/**
 * Why an attempt need not be sent again, from the bill as it was read afterwards; `null` while it still may be.
 *
 * A Refund does not say which `clientRefundId` made it. `ARRIVED` therefore asks for all that it does say: it is
 * new on the bill, one of the people who sent the attempt made it, and its items and its reason are the attempt's.
 * An equal amount alone means nothing. `ITEMS_TAKEN`: other Refunds have so many of its items that the server
 * would refuse it. In doubt it stays: sending it again is always safe.
 */
export const attemptEnd = (bill: SessionBill, attempt: RefundAttempt): "ARRIVED" | "ITEMS_TAKEN" | null => {
  const arrived = refundsSince(bill, attempt).some(
    ({ refundedBy, reason, lines }) =>
      refundedBy !== null &&
      attempt.sentBy.includes(refundedBy) &&
      reason === attempt.reason &&
      sameLines(lines, attempt.lines)
  );
  if (arrived) {
    return "ARRIVED";
  }
  const left = new Map(refundableLines(bill).map(({ productId, quantity }) => [productId, quantity]));
  return attempt.lines.every(({ productId, quantity }) => quantity <= (left.get(productId) ?? 0)) ? null : "ITEMS_TAKEN";
};
