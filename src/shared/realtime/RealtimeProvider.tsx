import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { plateVistaConfig } from "../../Config/plateVista.config";
import { useAuth } from "../../contexts/AuthContext";
import { fetchWsTicket } from "../../shared/api/wsTicket";
import { refreshSession } from "../../shared/api/tokens";
import { RealtimeClient, type RealtimeClientOptions } from "./client";
import {
  ProtocolError,
  type ClientMessageType,
  type ClientPayloadOf,
  type CloseAction,
  type RealtimeStatus,
  type EventData,
  type ServerEventName,
} from "./protocol";
import { useGuestAuth } from "../../features/guest-ordering/GuestAuthContext";
import { joinTable } from "../../features/guest-ordering/guestSession";

type RealtimeContextValue = {
  status: RealtimeStatus;
  sessionEnded: boolean;
  closeAction: CloseAction | null;
  fatalMessage: string;
  request: <T extends ClientMessageType, D = unknown>(
    type: T,
    payload: ClientPayloadOf<T>,
    requestId?: string
  ) => Promise<D>;
  subscribe: <K extends ServerEventName>(event: K, handler: (data: EventData<K>) => void) => () => void;
  disconnect: () => void;
  /**
   * Connects for a page that brings its own way in, whoever else is signed in here, until the returned
   * function is called. `getTicket` runs before every connect. The page shows the connection itself.
   */
  follow: (getTicket: () => Promise<string>) => () => void;
};

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

const isGuestPath = (pathname: string) => /^\/r\/[^/]+\/t\/[^/]+/.test(pathname);

/** The way back is at the top of this page, where the bar would lie on it; the page asks the server by itself. */
const isCheckoutPath = (pathname: string) => isGuestPath(pathname) && /\/checkout\/?$/.test(pathname);

/** Where staff follow the floor or the money live. Everywhere else in the dashboard there is no socket. */
const STAFF_SOCKET_PATHS = ["/bar", "/admin/kasse", "/admin/orders"];

const createRealtimeClient = (options: RealtimeClientOptions) => new RealtimeClient(options);

export const RealtimeProvider = ({
  children,
  createClient = createRealtimeClient,
}: {
  children?: ReactNode;
  /** Test seam: `src/test/mockRealtime.ts` passes a client without a socket. */
  createClient?: (options: RealtimeClientOptions) => RealtimeClient;
}) => {
  const location = useLocation();
  const { authToken, logout } = useAuth();
  const { session, setSession, clearSession } = useGuestAuth();
  const [status, setStatus] = useState<RealtimeStatus>("closed");
  const [sessionEnded, setSessionEnded] = useState(false);
  const [closeAction, setCloseAction] = useState<CloseAction | null>(null);
  const [fatalMessage, setFatalMessage] = useState("");
  const [followTicket, setFollowTicket] = useState<(() => Promise<string>) | null>(null);

  const tokenRef = useRef<string | null>(null);
  const guestRef = useRef(session);
  const staffTokenRef = useRef(authToken);
  const guestPathRef = useRef(false);
  const followTicketRef = useRef(followTicket);
  /** Staff get one refresh-and-retry on 4003 before being logged out. */
  const forbiddenRetriedRef = useRef(false);
  guestRef.current = session;
  staffTokenRef.current = authToken;
  followTicketRef.current = followTicket;
  guestPathRef.current = isGuestPath(location.pathname);

  const accessToken = guestPathRef.current ? session?.token ?? null : authToken;
  tokenRef.current = accessToken;

  const clientRef = useRef<RealtimeClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = createClient({
      wsBaseUrl: plateVistaConfig.VITE_WS_API_URL || "",
      getTicket: async () => {
        if (followTicketRef.current) {
          return followTicketRef.current();
        }
        const token = tokenRef.current;
        if (!token) {
          throw new Error("Missing access token");
        }
        return fetchWsTicket(guestPathRef.current ? token : undefined);
      },
      onStatusChange: (next) => {
        if (next === "open") {
          forbiddenRetriedRef.current = false;
        }
        setStatus(next);
      },
      onClose: (_code, _reason, action) => {
        setCloseAction(action);
        if (followTicketRef.current) {
          if (action === "reload") {
            setFatalMessage("Please reload the app.");
          } else if (action === "refreshToken") {
            // Once the client has settled: the next connect asks for a new ticket.
            void Promise.resolve().then(() => followTicketRef.current && clientRef.current?.connect());
          }
          return;
        }
        if (action === "guestThankYou") {
          setSessionEnded(true);
          return;
        }
        const refreshAndReconnect = async () => {
          try {
            if (guestPathRef.current && guestRef.current) {
              const current = guestRef.current;
              // Sends the stored guest token, so no join code is needed.
              const result = await joinTable(current.slug, current.qrCode);
              if (result.status === "joined") {
                tokenRef.current = result.session.token;
                setSession(result.session);
                clientRef.current?.connect();
                return;
              }
            } else if (!guestPathRef.current) {
              tokenRef.current = await refreshSession();
              clientRef.current?.connect();
              return;
            }
          } catch {
            // Refresh is unavailable. Staff must sign in again.
          }
          if (guestPathRef.current) {
            setFatalMessage("This table session expired. Scan the QR code again.");
            return;
          }
          logout();
        };
        if (action === "logout") {
          if (guestPathRef.current) {
            clearSession();
            setFatalMessage("This table session is no longer valid.");
            return;
          }
          if (!forbiddenRetriedRef.current) {
            forbiddenRetriedRef.current = true;
            void refreshAndReconnect();
            return;
          }
          logout();
          return;
        }
        if (action === "reload") {
          setFatalMessage("Please reload the app.");
          return;
        }
        if (action === "refreshToken") {
          void refreshAndReconnect();
        }
      },
    });
  }

  const enabled = guestPathRef.current
    ? Boolean(session?.token) && !sessionEnded
    : STAFF_SOCKET_PATHS.some((path) => location.pathname.startsWith(path)) && Boolean(authToken);

  useEffect(() => {
    const client = clientRef.current;
    if (!client || !followTicket) {
      return;
    }
    // Whatever connection there was belongs to someone else.
    client.disconnect();
    client.connect();
    return () => client.disconnect();
  }, [followTicket]);

  useEffect(() => {
    const client = clientRef.current;
    if (!client || followTicket) {
      return;
    }
    if (!enabled || !tokenRef.current) {
      client.disconnect();
      return;
    }
    client.connect();
  }, [enabled, accessToken, sessionEnded, followTicket]);

  useEffect(() => {
    if (!guestPathRef.current) {
      setSessionEnded(false);
    }
  }, [location.pathname]);

  const request = useMemo(() => {
    return <T extends ClientMessageType, D = unknown>(
      type: T,
      payload: ClientPayloadOf<T>,
      requestId?: string
    ) => {
      const client = clientRef.current;
      if (!client) {
        return Promise.reject(new ProtocolError("INTERNAL", "Not connected"));
      }
      return client.request<T, D>(type, payload, requestId);
    };
  }, []);

  const subscribe = useMemo(() => {
    return <K extends ServerEventName>(event: K, handler: (data: EventData<K>) => void) => {
      const client = clientRef.current;
      if (!client) {
        return () => undefined;
      }
      return client.subscribe(event, handler);
    };
  }, []);

  const disconnect = useMemo(() => {
    return () => clientRef.current?.disconnect();
  }, []);

  const follow = useMemo(() => {
    return (getTicket: () => Promise<string>) => {
      setFollowTicket(() => getTicket);
      return () => setFollowTicket((current) => (current === getTicket ? null : current));
    };
  }, []);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      status,
      sessionEnded,
      closeAction,
      fatalMessage,
      request,
      subscribe,
      disconnect,
      follow,
    }),
    [status, sessionEnded, closeAction, fatalMessage, request, subscribe, disconnect, follow]
  );

  const showsConnection = !followTicket && !fatalMessage && !isCheckoutPath(location.pathname);
  const connecting = status === "connecting" || status === "reconnecting" || (status === "closed" && enabled && !sessionEnded);

  return (
    <RealtimeContext.Provider value={value}>
      {fatalMessage && (
        <div className="fixed top-0 left-0 right-0 z-[1500] bg-amber-500 px-4 py-2 text-center text-sm text-black" role="alert">
          {fatalMessage}
        </div>
      )}
      {showsConnection && connecting && (
        <div className="fixed top-0 left-0 right-0 z-[1500] bg-amber-100 px-4 py-2 text-center text-sm text-amber-950" role="status">
          Connecting…
        </div>
      )}
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtime must be used within RealtimeProvider");
  }
  return context;
};
