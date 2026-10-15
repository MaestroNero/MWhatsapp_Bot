import { queryClient } from "./queryClient";
import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { apiRequest } from "./queryClient";

type User = {
  id: number;
  username: string;
  displayName: string;
  role: string;
  isActive: boolean;
  email?: string | null;
  tenantId?: number | null;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<{ homePath: string }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isCustomer: boolean;
  homePath: string;
};

const AuthContext = createContext<AuthContextType | null>(null);

function resolveHome(role?: string) {
  if (role === "super_admin") return "/admin";
  if (role === "customer") return "/dashboard";
  return "/app";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setIsLoading(false);
    })();
  }, [refresh]);

  async function login(username: string, password: string) {
    const res = await apiRequest("POST", "/api/auth/login", { username, password });
    const data = await res.json();
    queryClient.clear();
    setUser(data.user);
    return { homePath: data.homePath || resolveHome(data.user?.role) };
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    queryClient.clear();
    setUser(null);
  }

  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const isSuperAdmin = user?.role === "super_admin";
  const isCustomer = user?.role === "customer";
  const homePath = resolveHome(user?.role);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refresh, isAdmin, isSuperAdmin, isCustomer, homePath }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
