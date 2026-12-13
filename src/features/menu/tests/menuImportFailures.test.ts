import { describe, expect, it } from "vitest";
import { IMPORT_FAILED_MESSAGES, startImportFailure } from "../menuImportFailures";

describe("startImportFailure", () => {
  it("names the open draft, the daily limit and the unavailable import each in their own words", () => {
    expect(startImportFailure(409)).toBe(IMPORT_FAILED_MESSAGES.draftOpen);
    expect(startImportFailure(429)).toBe(IMPORT_FAILED_MESSAGES.dailyLimit);
    expect(startImportFailure(503)).toBe(IMPORT_FAILED_MESSAGES.unavailable);
  });

  it("leaves any other refusal to the API's own reason", () => {
    expect(startImportFailure(400)).toBeNull();
    expect(startImportFailure(500)).toBeNull();
    expect(startImportFailure(undefined)).toBeNull();
  });
});
