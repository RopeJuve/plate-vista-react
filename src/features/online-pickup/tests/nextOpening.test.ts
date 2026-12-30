import { describe, expect, it } from "vitest";
import { nextOpeningLabel } from "../nextOpening";

/** Wednesday 6 January 2027, 23:30 in Berlin and 17:30 in New York. */
const now = new Date("2027-01-06T22:30:00Z");

describe("nextOpeningLabel", () => {
  it.each([
    ["2027-01-06T22:45:00Z", "today at 23:45"],
    ["2027-01-06T23:15:00Z", "tomorrow at 00:15"],
    ["2027-01-07T10:00:00Z", "tomorrow at 11:00"],
    ["2027-01-08T10:00:00Z", "on Friday at 11:00"],
    ["2027-01-12T10:00:00Z", "on Tuesday at 11:00"],
    // The same weekday again needs its date.
    ["2027-01-13T10:00:00Z", "on Wednesday, 13 January at 11:00"],
  ])("%s in Berlin is %s", (instant, label) => {
    expect(nextOpeningLabel(instant, "Europe/Berlin", now)).toBe(label);
  });

  it("goes by the restaurant's clock, not the guest's", () => {
    expect(nextOpeningLabel("2027-01-07T03:00:00Z", "America/New_York", now)).toBe("today at 22:00");
  });

  it("counts days across a clock change", () => {
    // The clocks in Berlin go forward on 28 March 2027.
    expect(nextOpeningLabel("2027-03-28T09:00:00Z", "Europe/Berlin", new Date("2027-03-27T21:00:00Z"))).toBe(
      "tomorrow at 11:00"
    );
  });
});
