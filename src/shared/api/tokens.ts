import axios from "axios";
import { plateVistaConfig } from "../../Config/plateVista.config";

/**
 * Staff/customer login tokens.
 *
 * - The access token (1 hour) lives in memory only.
 * - The refresh token (30 days, single use) lives in `localStorage` so a
 *   reload keeps the user signed in.
 *
 * Refresh tokens rotate on every use and the server logs a login out on every
 * device if one is sent twice. So refreshes are shared within a tab (one
 * promise) and serialized across tabs (`navigator.locks`), and the refresh
 * token is re-read from storage inside the lock, after any other tab rotated it.
 *
 * Signing out starts a new session generation. A refresh that settles after
 * that drops its answer (and revokes the token it got) instead of signing the
 * device back in.
 */

const REFRESH_KEY = "refreshToken";
const LEGACY_ACCESS_KEY = "authToken";
const LOCK_NAME = "plate-vista:refresh";
const EARLY_REFRESH_MS = 60_000;

export type TokenBody = {
  accessToken?: unknown;
  token?: unknown;
  refreshToken?: unknown;
  expiresIn?: unknown;
};

const readLegacyAccessToken = () => {
  // Sessions from before refresh tokens kept the access token in storage.
  // Keep using it until it expires, then the user signs in again.
  const legacy = localStorage.getItem(LEGACY_ACCESS_KEY);
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  return legacy;
};

let accessToken: string | null = readLegacyAccessToken();
let refreshing: Promise<string> | null = null;
/** Bumped on every sign-out, so a refresh can tell it outlived its session. */
let sessionGeneration = 0;
let refreshingGeneration = 0;
/** The refresh token the in-flight refresh request carries, once it is sent. */
let sentRefreshToken: string | null = null;
let earlyRefreshTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

/** For `useSyncExternalStore`. */
export const subscribeTokens = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getAccessToken = () => accessToken;

export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);

export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

const clearEarlyRefresh = () => {
  if (earlyRefreshTimer) {
    clearTimeout(earlyRefreshTimer);
    earlyRefreshTimer = null;
  }
};

const scheduleEarlyRefresh = (expiresInSeconds: number) => {
  clearEarlyRefresh();
  if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
    return;
  }
  const delay = Math.max(expiresInSeconds * 1000 - EARLY_REFRESH_MS, 5_000);
  earlyRefreshTimer = setTimeout(() => {
    // A failure here surfaces on the next request, which refreshes on 401.
    void refreshSession().catch(() => undefined);
  }, delay);
};

const asToken = (value: unknown) => {
  if (typeof value !== "string" || !value) {
    return null;
  }
  return value.startsWith("Bearer ") ? value.slice(7) : value;
};

/**
 * Stores the tokens from login, register or refresh. Returns the access token.
 * A body without a refresh token (an older API) still logs in; the user signs
 * in again when the access token expires.
 */
export const saveTokens = (body: TokenBody, headerToken?: string | null): string | null => {
  const nextAccess = asToken(body.accessToken) || asToken(body.token) || asToken(headerToken);
  const nextRefresh = asToken(body.refreshToken);
  if (!nextAccess) {
    return null;
  }
  accessToken = nextAccess;
  if (nextRefresh) {
    localStorage.setItem(REFRESH_KEY, nextRefresh);
  }
  scheduleEarlyRefresh(Number(body.expiresIn));
  emit();
  return nextAccess;
};

export const clearTokens = () => {
  sessionGeneration += 1;
  clearEarlyRefresh();
  const hadTokens = Boolean(accessToken || getRefreshToken());
  accessToken = null;
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  if (hadTokens) {
    emit();
  }
};

const apiBase = () => String(plateVistaConfig.VITE_VERCEL_API_URL || "").replace(/\/$/, "");

const withRefreshLock = <T>(task: () => Promise<T>): Promise<T> => {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks?.request) {
    return task();
  }
  return locks.request(LOCK_NAME, task) as Promise<T>;
};

const postLogout = async (refreshToken: string) => {
  try {
    await axios.post(`${apiBase()}/auth/logout`, { refreshToken });
  } catch {
    // The local tokens are gone either way; the refresh token expires on its own.
  }
};

const isRejectedToken = (error: unknown) => {
  const status = (error as { response?: { status?: number } }).response?.status;
  return error instanceof SessionExpiredError || status === 400 || status === 401;
};

const runRefresh = () => {
  const generation = sessionGeneration;
  const signedOutSince = () => generation !== sessionGeneration;
  return withRefreshLock(async () => {
    // Read inside the lock: another tab may have rotated it a moment ago.
    const refreshToken = signedOutSince() ? null : getRefreshToken();
    if (!refreshToken) {
      throw new SessionExpiredError();
    }
    sentRefreshToken = refreshToken;
    try {
      const { data } = await axios.post(`${apiBase()}/auth/refresh`, { refreshToken });
      if (signedOutSince()) {
        // Signed out mid-refresh: drop the answer and revoke the rotated token.
        const rotated = asToken(data?.refreshToken);
        if (rotated) {
          void postLogout(rotated);
        }
        throw new SessionExpiredError();
      }
      const next = saveTokens(data ?? {});
      if (!next) {
        throw new SessionExpiredError();
      }
      return next;
    } catch (error) {
      if (signedOutSince()) {
        // Signed out mid-refresh and the server may never have seen the old
        // token, so revoke it now. Leave the new session's tokens alone.
        if (!isRejectedToken(error)) {
          void postLogout(refreshToken);
        }
        throw new SessionExpiredError();
      }
      if (isRejectedToken(error)) {
        clearTokens();
        throw new SessionExpiredError();
      }
      // Network or server error: keep the tokens, the caller may retry later.
      throw error;
    } finally {
      if (sentRefreshToken === refreshToken) {
        sentRefreshToken = null;
      }
    }
  });
};

/**
 * Trades the stored refresh token for a new access + refresh token pair.
 * Parallel callers share one request. Rejects with `SessionExpiredError` when
 * the user has to sign in again (tokens are already cleared by then).
 */
export const refreshSession = (): Promise<string> => {
  // A refresh from before a sign-out belongs to the old session; don't share it.
  if (!refreshing || refreshingGeneration !== sessionGeneration) {
    const current: Promise<string> = runRefresh().finally(() => {
      if (refreshing === current) {
        refreshing = null;
      }
    });
    refreshing = current;
    refreshingGeneration = sessionGeneration;
  }
  return refreshing;
};

/** Revokes the refresh token on the server, then forgets both tokens. */
export const revokeSession = async () => {
  const refreshToken = getRefreshToken();
  // A refresh already carrying this token revokes whatever it leaves behind;
  // sending it again would look like token reuse to the server.
  const refreshOwnsToken = refreshToken !== null && refreshToken === sentRefreshToken;
  clearTokens();
  if (!refreshToken || refreshOwnsToken) {
    return;
  }
  await postLogout(refreshToken);
};

// Another tab signed out: follow it.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== REFRESH_KEY || event.newValue !== null) {
      return;
    }
    // Also drops a refresh this tab still has in flight.
    sessionGeneration += 1;
    if (accessToken) {
      clearEarlyRefresh();
      accessToken = null;
      emit();
    }
  });
}
