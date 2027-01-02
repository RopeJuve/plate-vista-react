// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { guestToken } from "../../../mocks/handlers/tableBill";
import { mockTable } from "../../../mocks/overrides";
import { clearGuestStorage, joinTable, storedGuestSession } from "../guestSession";

afterEach(() => localStorage.clear());

describe("the visit a phone remembers", () => {
  it("is the one it joined, until the table closes", async () => {
    mockTable();
    await joinTable("demo", "qr-table-4");

    expect(storedGuestSession("demo", "qr-table-4")).toMatchObject({
      token: guestToken(),
      sessionId: "session-1",
      tableNumber: 4,
      slug: "demo",
      qrCode: "qr-table-4",
    });
    expect(storedGuestSession("demo", "qr-table-5")).toBeNull();

    clearGuestStorage("session-1", "qr-table-4");
    expect(storedGuestSession("demo", "qr-table-4")).toBeNull();
    expect(localStorage).toHaveLength(0);
  });

  it("is nothing when what is stored is no table token", () => {
    localStorage.setItem("guestToken:qr-table-4", "nonsense");

    expect(storedGuestSession("demo", "qr-table-4")).toBeNull();
  });
});
