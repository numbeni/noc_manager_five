import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UserRole = "admin" | "operator" | "viewer";

export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  displayName: string | null;
  email: string;
  username: string;
  role: UserRole;
  status: "active" | "inactive";
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  setupRequired: boolean | null;
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  setup: (data: {
    firstName: string;
    lastName: string;
    email: string;
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = "noc_auth_token";

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {}
}

function clearStoredToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

async function apiFetch(path: string, options?: RequestInit, token?: string | null): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string> ?? {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers,
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);

  const checkSetupStatus = useCallback(async () => {
    try {
      const res = await apiFetch("/auth/setup-status");
      if (res.ok) {
        const data = await res.json() as { setupRequired: boolean };
        setSetupRequired(data.setupRequired);
        return data.setupRequired;
      }
    } catch {}
    return false;
  }, []);

  const refreshUser = useCallback(async () => {
    const t = getStoredToken();
    if (!t) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch("/auth/me", {}, t);
      if (res.ok) {
        const data = await res.json() as { user: AuthUser };
        setUser(data.user);
      } else {
        clearStoredToken();
        setToken(null);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const needsSetup = await checkSetupStatus();
      if (!needsSetup) {
        await refreshUser();
      } else {
        setLoading(false);
      }
    }
    init();
  }, [checkSetupStatus, refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const err = await res.json() as { message?: string };
        return { ok: false, error: err.message ?? "invalid_credentials" };
      }
      const data = await res.json() as { user: AuthUser; token: string };
      storeToken(data.token);
      setToken(data.token);
      setUser(data.user);
      setSetupRequired(false);
      return { ok: true };
    } catch {
      return { ok: false, error: "network_error" };
    }
  }, []);

  const setup = useCallback(async (formData: {
    firstName: string;
    lastName: string;
    email: string;
    username: string;
    password: string;
  }) => {
    try {
      const res = await apiFetch("/auth/setup", {
        method: "POST",
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const err = await res.json() as { message?: string };
        return { ok: false, error: err.message ?? "setup_failed" };
      }
      const data = await res.json() as { user: AuthUser; token: string };
      storeToken(data.token);
      setToken(data.token);
      setUser(data.user);
      setSetupRequired(false);
      return { ok: true };
    } catch {
      return { ok: false, error: "network_error" };
    }
  }, []);

  const logout = useCallback(async () => {
    const t = getStoredToken();
    if (t) {
      try {
        await apiFetch("/auth/logout", { method: "POST" }, t);
      } catch {}
    }
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, setupRequired, login, setup, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function useAuthFetch() {
  const { token } = useAuth();
  return useCallback(async (path: string, options?: RequestInit) => {
    return apiFetch(path, options, token);
  }, [token]);
}
