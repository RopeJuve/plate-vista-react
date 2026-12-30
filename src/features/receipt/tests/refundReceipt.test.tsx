import { act, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import {
  PENDING_REFUND_RECEIPT_TOKEN,
  REFUND_RECEIPT_TOKEN,
  refundReceipt,
  refundReceiptsByToken,
} from "../../../mocks/fixtures/refunds";
import { apiPaths } from "../../../mocks/handlers/paths";
import { server } from "../../../mocks/server";
import "../RefundReceiptPage";

afterEach(() => {
  vi.useRealTimers();
  window.history.pushState({}, "", "/");
});

const openReceipt = (token: string) => {
  window.history.pushState({}, "", `/refund-receipts/${token}`);
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );
};

describe("/refund-receipts/:receiptToken", () => {
  it("shows what was given back, and that it is a refund and not a purchase", async () => {
    const authHeaders: Array<string | null> = [];
    server.use(
      http.get(apiPaths.refundReceipt, ({ request }) => {
        authHeaders.push(request.headers.get("Authorization"));
        return HttpResponse.json(refundReceipt);
      })
    );
    openReceipt(REFUND_RECEIPT_TOKEN);

    expect(await screen.findByRole("heading", { name: "Erstattungsbeleg" })).toBeInTheDocument();
    const data = screen.getByLabelText("Belegdaten");
    expect(data).toHaveTextContent("Beleg-Nr1043");
    expect(data).toHaveTextContent("Erstattet am07.11.2026, 20:00:00");
    expect(data).toHaveTextContent("Zum Beleg1042");
    expect(data).toHaveTextContent("Bezahlt am07.11.2026, 19:40:00");
    expect(data).toHaveTextContent("Abholnummer47");
    expect(screen.getByText("Margherita slice")).toBeInTheDocument();
    expect(screen.getByText("Erstattet").parentElement).toHaveTextContent(/12,00\s€/);
    expect(screen.queryByText("Summe")).not.toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Mehrwertsteuer" })).getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("Erstattet in bar")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "TSE-Signatur" })).toBeInTheDocument();
    expect(screen.queryByText("Danke für Ihren Besuch!")).not.toBeInTheDocument();
    expect(authHeaders).toEqual([null]);
  });

  it("waits for the signature, and shows it once it is there", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let receipt = refundReceiptsByToken[PENDING_REFUND_RECEIPT_TOKEN];
    server.use(http.get(apiPaths.refundReceipt, () => HttpResponse.json(receipt)));
    openReceipt(PENDING_REFUND_RECEIPT_TOKEN);

    expect(await screen.findByText("Signatur wird erstellt…")).toBeInTheDocument();
    expect(screen.getByLabelText("Belegdaten")).toHaveTextContent("Beleg-Nrwird nachgereicht");
    expect(screen.queryByText("Zum Beleg")).not.toBeInTheDocument();

    receipt = refundReceipt;
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(await screen.findByRole("region", { name: "TSE-Signatur" })).toBeInTheDocument();
  });

  it("knows no receipt for a refund that did not take effect", async () => {
    openReceipt("unknown");
    expect(await screen.findByRole("heading", { name: "Beleg nicht gefunden" })).toBeInTheDocument();
  });
});
