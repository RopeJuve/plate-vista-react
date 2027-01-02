/**
 * How long the guest has left, by their phone's clock. That clock can be wrong, so nothing here ever
 * says that the time is up: only the server does, and it is asked when it should be.
 */
const MINUTE_MS = 60_000;

const NOTICE_MINUTES = 5;

/** How long the server may take to notice that the time is up. After it, a clock that says so is a wrong one. */
const GRACE_MS = MINUTE_MS;

export type TimeNotice = {
  /** On screen; empty while there is enough time. */
  text: string;
  /** What a screen reader is told, which is less often than the text changes. */
  announcement: string;
  lastMinute: boolean;
};

export const NO_NOTICE: TimeNotice = { text: "", announcement: "", lastMinute: false };

/** The notice for the time that is left now, after the one that was shown before. */
export const timeNotice = (before: TimeNotice, leftMs: number): TimeNotice => {
  if (leftMs > NOTICE_MINUTES * MINUTE_MS || leftMs < -GRACE_MS) {
    return before.text ? NO_NOTICE : before;
  }
  const minutes = Math.max(1, Math.ceil(leftMs / MINUTE_MS));
  const text = `Less than ${minutes === 1 ? "a minute" : `${minutes} minutes`} left to pay`;
  if (text === before.text) {
    return before;
  }
  const lastMinute = minutes === 1;
  return { text, announcement: !before.text || lastMinute ? text : before.announcement, lastMinute };
};

/** One look takes two requests, and every guest on the restaurant's Wi-Fi shares one limit of 120 a minute. */
const LOOK_EVERY_MS = 15_000;

/** An open page may not hear that its payment ended, so the server is asked from time to time. */
export const nextLookMs = (leftMs: number) => {
  if (leftMs > 0) {
    return Math.min(LOOK_EVERY_MS, leftMs + 500);
  }
  return leftMs >= -GRACE_MS ? 3_000 : LOOK_EVERY_MS;
};
