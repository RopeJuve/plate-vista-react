import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { orderHistory } from "../../../mocks/fixtures/orders";
import { pickupBillPaidBy } from "../../../mocks/fixtures/refunds";
import { mockRefunds, mockRefundsNeedingAttentionResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
// The routes load these lazily; loaded up front, the first test does not wait for them.
import "../../../pages/Kasse";
import "../../../pages/Orders";
import { openDashboard } from "../../restaurant-settings/tests/openDashboard";

const attention = () => screen.findByRole("region", { name: "Refunds that need attention" });

describe("refunding from the order history", () => {
  it.each(["owner", "admin"])("lets an %s who can't open the staff screens refund a Pickup", async (role) => {
    const pickup = mockRefunds();
    server.use(
      http.get("*/orders", () => {
        const [order, table] = orderHistory.orders;
        const [bill] = pickup.bill().orders;
        return HttpResponse.json({ orders: [{ ...order, items: bill?.items ?? order.items }, table], total: 2 });
      })
    );
    pickup.endAs("done");
    const user = openDashboard("/admin/orders", role);

    const row = within(await screen.findByRole("row", { name: /Pickup 47/ }));
    expect(screen.getAllByRole("button", { name: /^Refunds of/ })).toHaveLength(1);
    await user.click(row.getByRole("button", { name: "Refunds of Pickup 47" }));

    const details = within(await screen.findByRole("dialog", { name: "Pickup 47" }));
    expect(await details.findByText(/Paid · Cash/)).toBeInTheDocument();
    await user.click(await details.findByRole("button", { name: "Refund" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Refund Pickup 47?" }));
    await user.click(dialog.getByRole("button", { name: "Choose all" }));
    await user.type(dialog.getByLabelText("Reason"), "Wrong order");
    await user.click(dialog.getByRole("button", { name: /^I gave back 12,00\s€$/ }));

    const list = within(await details.findByRole("list", { name: "Refunds" }));
    expect(list.getByText("Refunded")).toBeInTheDocument();
    expect(pickup.requests()).toHaveLength(1);
  });

  it("marks what was refunded, in full or in part", async () => {
    const [order] = orderHistory.orders;
    const withRefunded = (id: string, pickupNumber: number, refunded: number[]) => ({
      ...order,
      _id: id,
      pickupNumber,
      items: order.items.map((item, index) => ({ ...item, refundedQuantity: refunded[index] })),
    });
    server.use(
      http.get("*/orders", () =>
        HttpResponse.json({
          orders: [withRefunded("a", 47, [2, 1]), withRefunded("b", 48, [1, 0]), withRefunded("c", 49, [0, 0])],
          total: 3,
        })
      )
    );
    openDashboard("/admin/orders");

    expect(within(await screen.findByRole("row", { name: /Pickup 47/ })).getByText("Refunded")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Pickup 48/ })).getByText("Partly refunded")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Pickup 49/ })).queryByText(/refunded/i)).not.toBeInTheDocument();
  });

  it("says when the bill could not be loaded, and tries again", async () => {
    mockRefunds();
    server.use(http.get("*/sessions/:sessionId/bill", () => HttpResponse.json({}, { status: 500 }), { once: true }));
    const user = openDashboard("/admin/orders");
    await user.click(await screen.findByRole("button", { name: "Refunds of Pickup 47" }));
    await user.click(await screen.findByRole("button", { name: "Reload" }));
    expect(await screen.findByRole("button", { name: "Refund" })).toBeInTheDocument();
  });
});

describe("refunds that need attention", () => {
  it("lists them on the dashboard with their Pickup, and retries one from there", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    pickup.refundElsewhere("declined");
    pickup.endAs("done");
    const user = openDashboard("/admin/kasse");

    const section = within(await attention());
    expect(await section.findByText("Pickup 47 · Ada")).toBeInTheDocument();
    expect(section.getByText("Refund failed")).toBeInTheDocument();
    expect(section.getByText("The guest's bank declined the refund.")).toBeInTheDocument();
    expect(section.getByText("12,00 €")).toBeInTheDocument();

    await user.click(section.getByRole("button", { name: "Retry refund" }));
    expect(await screen.findByText(/^12,00 € refunded: Pickup 47$/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Refunds that need attention" })).not.toBeInTheDocument()
    );
  });

  it("keeps one that is still not done", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    pickup.refundElsewhere("unconfirmed");
    pickup.endAs("processing");
    const user = openDashboard("/admin/kasse");

    const section = within(await attention());
    expect(await section.findByText("Refund not confirmed")).toBeInTheDocument();
    await user.click(section.getByRole("button", { name: "Check now" }));
    expect(await section.findByText("Refund in progress")).toBeInTheDocument();
    expect(screen.queryByText(/refunded: Pickup 47/)).not.toBeInTheDocument();
  });

  it("says when they could not be loaded, which is not the same as none", async () => {
    mockRefundsNeedingAttentionResponse(500);
    const user = openDashboard("/admin/kasse");
    const section = within(await attention());
    expect(await section.findByRole("alert")).toHaveTextContent("Could not load the refunds that need attention.");

    mockRefunds().refundElsewhere("declined");
    await user.click(section.getByRole("button", { name: "Reload list" }));
    expect(await section.findByText("Refund failed")).toBeInTheDocument();
  });
});
