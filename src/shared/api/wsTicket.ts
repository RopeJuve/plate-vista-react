import api from "./client";
import { guestRequest } from "./guestRequest";

const readTicket = (data: unknown) => {
  const ticket = (data as { ticket?: unknown } | null)?.ticket;
  if (typeof ticket !== "string" || !ticket) {
    throw new Error("WebSocket ticket was not returned");
  }
  return ticket;
};

/**
 * Mints a one-shot WebSocket ticket (`POST /ws-ticket`). Called before every
 * connect and reconnect. A ticket expires after 60 seconds and works once.
 *
 * Without a token this is a staff call through the shared client, which
 * refreshes an expired access token on 401. Guests pass their table token.
 */
export const fetchWsTicket = async (guestToken?: string): Promise<string> => {
  if (!guestToken) {
    const { data } = await api.post("/ws-ticket", {});
    return readTicket(data);
  }
  const { data } = await guestRequest("/ws-ticket", guestToken, { method: "POST", data: {} });
  return readTicket(data);
};
