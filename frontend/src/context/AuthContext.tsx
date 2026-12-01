"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AuthSnapshot } from "@/types";

interface AuthContextType {
  auth: AuthSnapshot;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const unauthenticatedSnapshot: AuthSnapshot = {
  authHydrated: true,
  isAuthenticated: false,
  userRole: null,
  userFullName: null,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [auth, setAuth] = useState<AuthSnapshot>({
    authHydrated: false,
    isAuthenticated: false,
    userRole: null,
    userFullName: null,
  });

  useEffect(() => {
    let active = true;

    // Clean up any legacy client-stored credentials from earlier versions
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      localStorage.removeItem("fullName");
    }

    api
      .get("/api/v1/auth/users/me")
      .then((res) => {
        if (!active) return;
        setAuth({
          authHydrated: true,
          isAuthenticated: true,
          userRole: res.data?.role ?? "user",
          userFullName: res.data?.full_name ?? null,
        });
      })
      .catch(() => {
        if (!active) return;
        setAuth(unauthenticatedSnapshot);
      });

    const handleUnauthorized = () => {
      setAuth(unauthenticatedSnapshot);
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, []);

  const login = async (email: string, password: string) => {
    const params = new URLSearchParams();
    params.append("username", email);
    params.append("password", password);

    const response = await api.post("/api/v1/auth/login", params);
    const data = response.data;

    setAuth({
      authHydrated: true,
      isAuthenticated: Boolean(data.authenticated),
      userRole: data.role ?? "user",
      userFullName: data.full_name ?? null,
    });
  };

  const register = async (
    email: string,
    password: string,
    fullName: string,
  ) => {
    await api.post("/api/v1/auth/register", {
      email,
      password,
      full_name: fullName,
    });
  };

  const logout = async () => {
    try {
      await api.post("/api/v1/auth/logout");
    } catch {
      // Clear local session state even if network request fails
    }
    setAuth(unauthenticatedSnapshot);
  };

  return (
    <AuthContext.Provider value={{ auth, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
