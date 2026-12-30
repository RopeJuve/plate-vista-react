import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { mockOnlinePickups } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens, getAccessToken, saveTokens } from "../../../shared/api/tokens";

/** The browser's socket: the test plays the server. */
class FakeSocket {
  static opened: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;

  constructor(public url: string) {
    FakeSocket.opened.push(this);
  }

  send() {}
  close() {}
}

const TABLE_KEY = "guestToken:qr-7";

/** The Authorization of every request to `/ws-ticket` and `/pickups/…`. */
let sent: { path: string; authorization: string | null }[];

const recordRequest = ({ request }: { request: Request }) => {
  const path = new URL(request.url).pathname.replace(/^\/api\/v1/, "");
  if (/^\/(ws-ticket|pickups)/.test(path)) {
    sent.push({ path, authorization: request.headers.get("authorization") });
  }
};

const openPaidPickup = async () => {
  const pickups = mockOnlinePickups();
  const token = pickups.place();
  pickups.markPaid(token);
  window.history.pushState({}, "", `/r/pizza-eck/pickup/${token}`);
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );
  await screen.findByRole("heading", { level: 1, name: "Pickup 47" }, { timeout: 10_000 });
  await waitFor(() => expect(FakeSocket.opened).toHaveLength(1));
  act(() => FakeSocket.opened[0].onopen?.());
  return { pickups, token };
};

beforeEach(() => {
  sent = [];
  FakeSocket.opened = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  let tickets = 0;
  server.use(http.post("*/ws-ticket", () => HttpResponse.json({ ticket: `ticket-${(tickets += 1)}`, expiresIn: 60 })));
  server.events.on("request:start", recordRequest);
});

afterEach(() => {
  server.events.removeListener("request:start", recordRequest);
  vi.unstubAllGlobals();
  clearTokens();
  localStorage.clear();
});

describe("following a Pickup live", () => {
  it("uses the Pickup's own token and leaves a staff and a table login on this device alone", async () => {
    saveTokens({ accessToken: "staff-token" });
    localStorage.setItem(TABLE_KEY, "table-token");

    const { token } = await openPaidPickup();

    expect(FakeSocket.opened[0].url).toMatch(/v=2&ticket=ticket-1$/);
    expect(sent.filter(({ path }) => path.startsWith("/pickups")).map(({ authorization }) => authorization)).toEqual(
      expect.not.arrayContaining(["Bearer staff-token"])
    );
    expect(sent).toContainEqual({ path: "/ws-ticket", authorization: `Bearer guest-of-${token}` });
    expect(getAccessToken()).toBe("staff-token");
    expect(localStorage.getItem(TABLE_KEY)).toBe("table-token");
    expect(JSON.stringify(localStorage)).not.toContain(`guest-of-${token}`);
  });

  it("catches up on what it missed when the connection is back", async () => {
    const { pickups, token } = await openPaidPickup();
    expect(await screen.findByText("Live")).toBeInTheDocument();

    act(() => FakeSocket.opened[0].onclose?.({ code: 1006, reason: "" }));
    expect(await screen.findByText("Reconnecting")).toBeInTheDocument();
    // Let the read that follows the drop pass, so only the reconnect can bring the news.
    await screen.findByRole("heading", { name: "Received" });
    await waitFor(() => expect(FakeSocket.opened).toHaveLength(2), { timeout: 5_000 });
    pickups.move(token, "ready");
    act(() => FakeSocket.opened[1].onopen?.());

    expect(await screen.findByRole("heading", { name: "Ready to collect" })).toBeInTheDocument();
    expect(FakeSocket.opened[1].url).toMatch(/ticket=ticket-2$/);
  });

  it("comes back with a new token when the old one ran out", async () => {
    await openPaidPickup();

    act(() => FakeSocket.opened[0].onclose?.({ code: 4001, reason: "" }));

    await waitFor(() => expect(FakeSocket.opened).toHaveLength(2));
    expect(sent.filter(({ path }) => path.endsWith("/guest-token"))).toHaveLength(2);
  });

  it("shows how it ended when the server closes the connection first, and stays away", async () => {
    const { pickups, token } = await openPaidPickup();

    pickups.move(token, "served");
    act(() => FakeSocket.opened[0].onclose?.({ code: 4004, reason: "" }));

    expect(await screen.findByRole("heading", { name: "Handed over" })).toBeInTheDocument();
    expect(FakeSocket.opened).toHaveLength(1);
  });
});
