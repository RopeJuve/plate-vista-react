import { vi } from "vitest";

const realLocation = window.location;

/**
 * Records where a page sends the browser. `location.assign` cannot be spied on in jsdom, so this swaps
 * in a location that records it, until `restoreLocation`.
 */
export const recordLocationAssign = () => {
  const assign = vi.fn<(url: string) => void>();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: new Proxy({} as Location, {
      get: (_, key) => {
        if (key === "assign") {
          return assign;
        }
        const value = Reflect.get(realLocation, key, realLocation);
        return typeof value === "function" ? value.bind(realLocation) : value;
      },
    }),
  });
  return assign;
};

export const restoreLocation = () =>
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
