import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ToastProvider from "../../../Components/ToastProvider";
import { pickupBillPaidBy } from "../../../mocks/fixtures/refunds";
import { mockRefunds } from "../../../mocks/overrides";
import Kasse from "../../../pages/Kasse";
import { clearTokens, saveTokens } from "../../../shared/api/tokens";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";

afterEach(() => clearTokens());

describe("refunds that need attention while the page is open", () => {
  it("gets one that the bank sent back, days after it was done", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("CARD_READER"));
    const refund = pickup.refundElsewhere();
    saveTokens({ accessToken: "test-token" });
    const realtime = createMockRealtime();
    render(
      <RealtimeTestProviders realtime={realtime} path="/admin/kasse">
        <ToastProvider>
          <Kasse />
        </ToastProvider>
      </RealtimeTestProviders>
    );
    await screen.findByRole("list", { name: "Refunded online payments" });
    expect(screen.queryByRole("region", { name: "Refunds that need attention" })).not.toBeInTheDocument();

    realtime.emit("refund.updated", { refund: pickup.changeLater(refund.id, "cardGone") });

    const section = within(await screen.findByRole("region", { name: "Refunds that need attention" }));
    expect(section.getByText("Refund came back")).toBeInTheDocument();
    expect(section.getByText(/still owed this money/)).toBeInTheDocument();
  });
});
