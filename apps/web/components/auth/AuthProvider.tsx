"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  csrfToken: string | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  setSessionState: (user: SessionUser | null, csrfToken: string | null) => void;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("fb-theme");
      const resolved =
        stored === "light" || stored === "dark"
          ? stored
          : window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
      document.documentElement.classList.toggle("dark", resolved === "dark");
    } catch {
    }
  }, [pathname]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/auth/session", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setCsrfToken(null);
        return;
      }
      const data = (await res.json()) as {
        authenticated: boolean;
        csrfToken?: string;
        user: SessionUser | null;
      };
      setUser(data.authenticated ? data.user : null);
      setCsrfToken(data.authenticated ? data.csrfToken || null : null);
    } catch {
      setUser(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const setSessionState = useCallback((nextUser: SessionUser | null, nextToken: string | null) => {
    setUser(nextUser);
    setCsrfToken(nextToken);
  }, []);

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const isForm = typeof FormData !== "undefined" && init?.body instanceof FormData;
      if (!isForm && !headers.has("Content-Type") && init?.body) {
        headers.set("Content-Type", "application/json");
      }
      if (csrfToken && init?.method && init.method !== "GET") {
        headers.set("X-CSRF-Token", csrfToken);
      }
      return fetch(path, { ...init, headers });
    },
    [csrfToken]
  );

  const logout = useCallback(async () => {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    setCsrfToken(null);
  }, [apiFetch]);

  return (
    <AuthContext.Provider
      value={{ user, csrfToken, loading, refreshSession, setSessionState, apiFetch, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
