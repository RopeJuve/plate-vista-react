import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach } from "vitest";
import App from "../../../App";
import ToastProvider from "../../../Components/ToastProvider";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { server } from "../../../mocks/server";
import { clearTokens, saveTokens } from "../../../shared/api/tokens";

/** Signs in with this role (and position, for the staff screens) and opens the dashboard at `path`, as a reload or a direct link would. */
export const openDashboard = (path: string, role = "owner", position?: string) => {
  server.use(
    http.get("*/auth/user", () => HttpResponse.json({ user: { _id: "employee-1", role, position } })),
    http.get("*/statistics/*", () => HttpResponse.json([])),
    http.get("*/table", () => HttpResponse.json([]))
  );
  saveTokens({ accessToken: "test-token" });
  window.history.pushState({}, "", path);
  render(
    <ContextProvider>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </ContextProvider>
  );
  return userEvent.setup();
};

afterEach(() => {
  clearTokens();
  localStorage.clear();
  sessionStorage.clear();
  window.history.pushState({}, "", "/");
});
