"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import apiService from "../services/ApiService";
import type { ReactNode } from "react";
import type { ApiError } from "../services/ApiService";

export const AUTH_STATUS = Object.freeze({
  CHECKING: "checking",
  AUTHENTICATED: "authenticated",
  ANONYMOUS: "anonymous",
} as const);

type AuthStatus = (typeof AUTH_STATUS)[keyof typeof AUTH_STATUS];
type AuthUser = { phone: string | null };
type RefreshOptions = { showChecking?: boolean };
type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  sessionVersion: number;
  isAuthenticated: boolean;
  refreshSession: (options?: RefreshOptions) => Promise<AuthUser | null>;
  invalidateSession: () => void;
  devLogin: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(AUTH_STATUS.CHECKING);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const statusRef = useRef<AuthStatus>(AUTH_STATUS.CHECKING);

  const setSession = useCallback((nextStatus: AuthStatus, nextUser: AuthUser | null = null) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
    setUser(nextUser);
  }, []);

  const invalidateSession = useCallback(() => {
    if (statusRef.current === AUTH_STATUS.ANONYMOUS) return;
    setSession(AUTH_STATUS.ANONYMOUS);
    setSessionVersion((value) => value + 1);
  }, [setSession]);

  const refreshSession = useCallback(
    async ({ showChecking = true }: RefreshOptions = {}): Promise<AuthUser | null> => {
      if (showChecking) setSession(AUTH_STATUS.CHECKING);
      try {
        const profile = await apiService.getCurrentUser();
        if (!profile?.authenticated) {
          invalidateSession();
          return null;
        }
        const safeUser = { phone: profile.phone ?? null };
        setSession(AUTH_STATUS.AUTHENTICATED, safeUser);
        return safeUser;
      } catch (error) {
        if ((error as ApiError).status === 401) {
          invalidateSession();
          return null;
        }
        setSession(AUTH_STATUS.ANONYMOUS);
        throw error;
      }
    },
    [invalidateSession, setSession],
  );

  const devLogin = useCallback(async () => {
    await apiService.devLogin();
    return refreshSession();
  }, [refreshSession]);
  const logout = useCallback(async () => {
    try {
      await apiService.logout();
    } catch (error) {
      if ((error as ApiError).status !== 401) throw error;
    } finally {
      invalidateSession();
    }
  }, [invalidateSession]);

  useEffect(() => {
    const removeHandler = apiService.setUnauthorizedHandler(invalidateSession);
    refreshSession().catch(() => undefined);
    return removeHandler;
  }, [invalidateSession, refreshSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionVersion,
      isAuthenticated: status === AUTH_STATUS.AUTHENTICATED,
      refreshSession,
      invalidateSession,
      devLogin,
      logout,
    }),
    [
      status,
      user,
      sessionVersion,
      refreshSession,
      invalidateSession,
      devLogin,
      logout,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
