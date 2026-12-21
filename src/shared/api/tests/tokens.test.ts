import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("axios", () => ({ default: { post } }));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

type StorageListener = (event: { key: string | null; newValue: string | null }) => void;
const storageListeners: StorageListener[] = [];
vi.stubGlobal("window", {
  addEventListener: (type: string, listener: StorageListener) => {
    if (type === "storage") {
      storageListeners.push(listener);
    }
  },
});
/** Another tab signed out: it removed the refresh token from shared storage. */
const signOutInAnotherTab = () => {
  store.delete("refreshToken");
  storageListeners.forEach((listener) => listener({ key: "refreshToken", newValue: null }));
};

const tokens = await import("../tokens");

describe("refresh tokens", () => {
  beforeEach(() => {
    post.mockReset();
    tokens.clearTokens();
    store.clear();
  });

  it("sends one refresh for parallel callers and saves the rotated pair", async () => {
    tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    post.mockResolvedValue({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });

    const [a, b] = await Promise.all([tokens.refreshSession(), tokens.refreshSession()]);

    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1]).toEqual({ refreshToken: "refresh-1" });
    expect(a).toBe("access-2");
    expect(b).toBe("access-2");
    expect(tokens.getAccessToken()).toBe("access-2");
    expect(tokens.getRefreshToken()).toBe("refresh-2");
  });

  it("clears both tokens when the server rejects the refresh token", async () => {
    tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    post.mockRejectedValue({ response: { status: 401 } });

    await expect(tokens.refreshSession()).rejects.toBeInstanceOf(tokens.SessionExpiredError);
    expect(tokens.getAccessToken()).toBeNull();
    expect(tokens.getRefreshToken()).toBeNull();
  });

  it("keeps the tokens on a network error so a later retry can refresh", async () => {
    tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    post.mockRejectedValue(new Error("offline"));

    await expect(tokens.refreshSession()).rejects.toThrow("offline");
    expect(tokens.getRefreshToken()).toBe("refresh-1");
  });

  describe("signing out while a refresh is in flight", () => {
    const deferred = <T,>() => {
      let resolve!: (value: T) => void;
      let reject!: (reason: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
    const callsTo = (path: string) => post.mock.calls.filter(([url]) => String(url).endsWith(path));

    it("stays signed out when the refresh answers after logout", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const refresh = deferred<unknown>();
      post.mockImplementation((url: string) =>
        url.endsWith("/auth/refresh") ? refresh.promise : Promise.resolve({ data: {} })
      );

      const pending = tokens.refreshSession();
      await tokens.revokeSession();
      refresh.resolve({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });

      await expect(pending).rejects.toBeInstanceOf(tokens.SessionExpiredError);
      expect(tokens.getAccessToken()).toBeNull();
      expect(tokens.getRefreshToken()).toBeNull();
    });

    it("revokes the rotated refresh token instead of re-sending the one the refresh used", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const refresh = deferred<unknown>();
      post.mockImplementation((url: string) =>
        url.endsWith("/auth/refresh") ? refresh.promise : Promise.resolve({ data: {} })
      );

      const pending = tokens.refreshSession().catch(() => undefined);
      await tokens.revokeSession();
      refresh.resolve({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });
      await pending;

      expect(callsTo("/auth/logout").map(([, body]) => body)).toEqual([{ refreshToken: "refresh-2" }]);
    });

    it("revokes the old refresh token when the in-flight refresh never reached the server", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const refresh = deferred<unknown>();
      post.mockImplementation((url: string) =>
        url.endsWith("/auth/refresh") ? refresh.promise : Promise.resolve({ data: {} })
      );

      const pending = tokens.refreshSession().catch(() => undefined);
      await tokens.revokeSession();
      refresh.reject(new Error("offline"));
      await pending;

      expect(tokens.getRefreshToken()).toBeNull();
      expect(callsTo("/auth/logout").map(([, body]) => body)).toEqual([{ refreshToken: "refresh-1" }]);
    });

    it("lets a fresh login after logout survive the late refresh answer", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const refresh = deferred<unknown>();
      post.mockImplementation((url: string) =>
        url.endsWith("/auth/refresh") ? refresh.promise : Promise.resolve({ data: {} })
      );

      const pending = tokens.refreshSession().catch(() => undefined);
      await tokens.revokeSession();
      tokens.saveTokens({ accessToken: "access-new", refreshToken: "refresh-new" });
      refresh.resolve({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });
      await pending;

      expect(tokens.getAccessToken()).toBe("access-new");
      expect(tokens.getRefreshToken()).toBe("refresh-new");
    });

    it("gives a fresh login its own refresh instead of the stale one", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const stale = deferred<unknown>();
      post.mockImplementation((url: string, body: { refreshToken?: string }) => {
        if (!url.endsWith("/auth/refresh")) {
          return Promise.resolve({ data: {} });
        }
        return body.refreshToken === "refresh-1"
          ? stale.promise
          : Promise.resolve({ data: { accessToken: "access-3", refreshToken: "refresh-3" } });
      });

      const pending = tokens.refreshSession().catch(() => undefined);
      await tokens.revokeSession();
      tokens.saveTokens({ accessToken: "access-new", refreshToken: "refresh-new" });

      await expect(tokens.refreshSession()).resolves.toBe("access-3");
      stale.resolve({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });
      await pending;
      expect(tokens.getAccessToken()).toBe("access-3");
      expect(tokens.getRefreshToken()).toBe("refresh-3");
    });

    it("stays signed out when another tab signs out mid-refresh", async () => {
      tokens.saveTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
      const refresh = deferred<unknown>();
      post.mockImplementation((url: string) =>
        url.endsWith("/auth/refresh") ? refresh.promise : Promise.resolve({ data: {} })
      );

      const pending = tokens.refreshSession();
      signOutInAnotherTab();
      refresh.resolve({ data: { accessToken: "access-2", refreshToken: "refresh-2" } });

      await expect(pending).rejects.toBeInstanceOf(tokens.SessionExpiredError);
      expect(tokens.getAccessToken()).toBeNull();
      expect(tokens.getRefreshToken()).toBeNull();
      expect(callsTo("/auth/logout").map(([, body]) => body)).toEqual([{ refreshToken: "refresh-2" }]);
    });
  });
});
