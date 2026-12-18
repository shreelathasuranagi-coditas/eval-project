import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import * as authApi from "@/lib/auth-api";
import { ApiError, setAccessToken, setUnauthorizedHandler } from "@/lib/api-client";
import { registerWebSocketAuthRejectedHandler } from "@/lib/websocket-auth";
import type { MeResponse, User } from "@/lib/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: User | null;
  organizations: MeResponse["organizations"];
  accessToken: string | null;
  status: AuthStatus;
  /** True while the Session-Expired modal should be shown. */
  sessionExpired: boolean;
  returnTo: string | null;
  signup: (email: string, password: string) => Promise<MeResponse>;
  login: (email: string, password: string) => Promise<MeResponse>;
  logout: () => void;
  /** Called by the Session-Expired modal's "Log in again" button. */
  acknowledgeSessionExpired: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<MeResponse["organizations"]>([]);
  const [token, setTokenState] = useState<string | null>(null);
  const [status, setStatus] = useState<AuthStatus>("unauthenticated");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);

  const applySession = useCallback((accessToken: string, me: MeResponse) => {
    setTokenState(accessToken);
    setAccessToken(accessToken);
    setUser({ id: me.id, email: me.email });
    setOrganizations(me.organizations);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setTokenState(null);
    setAccessToken(null);
    setUser(null);
    setOrganizations([]);
    setStatus("unauthenticated");
  }, []);

  // Wire the API client's 401 interceptor: if we currently believe we're
  // logged in, this is a genuine session expiry (show modal, preserve
  // returnTo); if we were never authenticated, there's nothing to preserve —
  // the RequireAuth guard handles the redirect-to-/login case instead.
  useEffect(() => {
    const handleUnauthorized = () => {
      setStatus((current) => {
        if (current === "authenticated") {
          setReturnTo(window.location.pathname + window.location.search);
          setSessionExpired(true);
          setAccessToken(null);
          setUser(null);
          setOrganizations([]);
          return "unauthenticated";
        }
        return current;
      });
    };
    setUnauthorizedHandler(handleUnauthorized);
    // A rejected/closed-with-4403 WebSocket handshake is this module's
    // equivalent of a REST 401 — surface the same Session-Expired modal
    // (websocket-auth.ts docstring) instead of a silent connection failure.
    registerWebSocketAuthRejectedHandler(handleUnauthorized);
    return () => {
      setUnauthorizedHandler(null);
      registerWebSocketAuthRejectedHandler(null);
    };
  }, []);

  const signup = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.signup(email, password);
      setAccessToken(res.access_token);
      const me = await authApi.getMe();
      applySession(res.access_token, me);
      return me;
    },
    [applySession]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login(email, password);
      setAccessToken(res.access_token);
      const me = await authApi.getMe();
      applySession(res.access_token, me);
      return me;
    },
    [applySession]
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const acknowledgeSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      organizations,
      accessToken: token,
      status,
      sessionExpired,
      returnTo,
      signup,
      login,
      logout,
      acknowledgeSessionExpired,
    }),
    [user, organizations, token, status, sessionExpired, returnTo, signup, login, logout, acknowledgeSessionExpired]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export { ApiError };
