import { expect, it } from "vitest";
import { checkoutKind } from "../checkoutSetting";

it.each([
  ["in_app", "in_app"],
  ["hosted", "hosted"],
  ["", "hosted"],
  [undefined, "hosted"],
  ["in-app", "hosted"],
])("asks for the Checkout that is set (%s), and the hosted one otherwise", (VITE_CHECKOUT, kind) => {
  expect(checkoutKind({ VITE_CHECKOUT })).toBe(kind);
});
