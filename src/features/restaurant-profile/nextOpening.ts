const DAY = 24 * 60 * 60_000;

const partsAt = (instant: Date, timezone: string) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .map(({ type, value }) => [type, value])
  );

/** The calendar day there, as a count of days: hours and clock changes don't matter to "tomorrow". */
const dayNumber = ({ day, month, year }: Record<string, string>) => Date.parse(`${day} ${month} ${year} UTC`) / DAY;

/**
 * "today at 17:00", "tomorrow at 11:00", "on Monday at 11:00", and with the date from a week ahead on:
 * by the restaurant's clock and calendar, whatever the guest's phone is set to.
 */
export const nextOpeningLabel = (nextOpensAt: string, timezone: string, now: Date): string => {
  const opening = partsAt(new Date(nextOpensAt), timezone);
  const daysAhead = dayNumber(opening) - dayNumber(partsAt(now, timezone));
  const time = `${opening.hour}:${opening.minute}`;
  if (daysAhead <= 0) {
    return `today at ${time}`;
  }
  if (daysAhead === 1) {
    return `tomorrow at ${time}`;
  }
  const date = daysAhead < 7 ? "" : `, ${opening.day} ${opening.month}`;
  return `on ${opening.weekday}${date} at ${time}`;
};

/** What is known about the restaurant's next opening. */
export type NextOpening = {
  nextOpensAt?: string | null;
  /** The restaurant's own; without it no time is shown, as it could be the wrong one. */
  timezone?: string | null;
};

/** "You can order again tomorrow at 11:00.", with `what` for its beginning. */
export const orderAgainText = (what: string, { nextOpensAt, timezone }: NextOpening): string =>
  `${what} again ${nextOpensAt && timezone ? nextOpeningLabel(nextOpensAt, timezone, new Date()) : "once it opens"}.`;
