"use client";

import { AuthUser } from "@nro-weather/shared";
import { useRouter } from "next/navigation";
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { apiFetch } from "../lib/api";

type AuthContextValue = {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    localStorage.removeItem("agroclima_brasil_token");
    localStorage.removeItem("agroclima_brasil_user");
    apiFetch<{ user: AuthUser }>("/auth/me")
      .then((response) => {
        setToken("cookie-session");
        setUser(response.user);
      })
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const logout = useCallback(() => {
    void apiFetch<void>("/auth/logout", { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
    setToken(null);
    setUser(null);
    router.push("/login");
  }, [router]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await apiFetch<{ user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });

    setToken("cookie-session");
    setUser(response.user);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      login,
      logout
    }),
    [token, user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser utilizado dentro de AuthProvider");
  }
  return context;
}
