import { describe, expect, it } from "vitest";
import { nextLookMs, NO_NOTICE, timeNotice, type TimeNotice } from "../timeToPay";

const MINUTE = 60_000;

/** What is on screen after the page has been open with this much time left, one after the other. */
const after = (...left: number[]) => left.reduce<TimeNotice>(timeNotice, NO_NOTICE);

describe("the notice for the last 5 minutes", () => {
  it("is not there before", () => {
    expect(after(30 * MINUTE, 5 * MINUTE + 1)).toEqual({ text: "", announcement: "" });
  });

  it.each([
    [5 * MINUTE, "Less than 5 minutes left to pay"],
    [4 * MINUTE + 1, "Less than 5 minutes left to pay"],
    [2 * MINUTE, "Less than 2 minutes left to pay"],
    [MINUTE, "Less than a minute left to pay"],
    [1, "Less than a minute left to pay"],
  ])("with %i ms left says: %s", (left, text) => {
    expect(after(left).text).toBe(text);
  });

  it("is announced when it appears and for the last minute, not every minute", () => {
    expect(after(5 * MINUTE).announcement).toBe("Less than 5 minutes left to pay");
    expect(after(5 * MINUTE, 3 * MINUTE).announcement).toBe("Less than 5 minutes left to pay");
    expect(after(5 * MINUTE, 3 * MINUTE, MINUTE).announcement).toBe("Less than a minute left to pay");
  });

  it("never says that the time is up, and goes away when the phone's clock turns out to be wrong", () => {
    expect(after(MINUTE, -30_000).text).toBe("Less than a minute left to pay");
    expect(after(MINUTE, -30_000, -2 * MINUTE)).toEqual(NO_NOTICE);
  });
});

describe("when to ask the server again", () => {
  it("is every 15 seconds", () => {
    expect(nextLookMs(20 * MINUTE)).toBe(15_000);
  });

  it("is right after the time is up, and then often until the server says so too", () => {
    expect(nextLookMs(4_000)).toBe(4_500);
    expect(nextLookMs(-1)).toBe(3_000);
  });

  it("is no more often than usual when only the phone's clock says that the time is up", () => {
    expect(nextLookMs(-10 * MINUTE)).toBe(15_000);
  });
});
