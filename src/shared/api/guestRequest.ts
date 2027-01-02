import axios, { type AxiosRequestConfig } from "axios";
import { plateVistaConfig } from "../../Config/plateVista.config";

/**
 * A request as a guest, with their table token. It goes around the shared client, which sends the staff's
 * own token and refreshes it. Callers show their own errors.
 */
export const guestRequest = <T>(path: string, guestToken: string, config: AxiosRequestConfig = {}) =>
  axios.request<T>({
    ...config,
    url: `${String(plateVistaConfig.VITE_VERCEL_API_URL || "").replace(/\/$/, "")}${path}`,
    headers: { Authorization: `Bearer ${guestToken}` },
  });
