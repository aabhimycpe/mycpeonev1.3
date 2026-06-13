import React, { createContext, useContext, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  useGetCurrentUser,
  getGetCurrentUserQueryKey,
  login as loginApi,
  logout as logoutApi,
  registerCandidate as registerCandidateApi,
  registerClient as registerClientApi,
  type CurrentUser,
  type LoginInput,
  type CandidateRegisterInput,
  type ClientRegisterInput,
} from "@workspace/api-client-react";

export type { CurrentUser };
type LoginBody = LoginInput;
type RegisterBody = CandidateRegisterInput;
type RegisterClientBody = ClientRegisterInput;

type AuthContextValue = {
  user: CurrentUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (body: LoginBody) => Promise<CurrentUser>;
  registerCandidate: (body: RegisterBody) => Promise<CurrentUser>;
  registerClient: (body: RegisterClientBody) => Promise<CurrentUser>;
  logout: () => Promise<void>;
};

// localStorage key for the user's last-visited department/module. Shared with
// the Layout sidebar so login/logout can reset it (avoids cross-session leak).
export const MODULE_STORAGE_KEY = "mycpe.activeModule";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const { data, isLoading } = useGetCurrentUser({
    query: {
      retry: false,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  });

  const user = data ?? null;

  const login = useCallback(
    async (body: LoginBody) => {
      const result = await loginApi(body);
      // Reset any remembered active module from a previous session so a fresh
      // login starts neutral (no department nav leaks onto Home / AI pages).
      try {
        window.localStorage.removeItem(MODULE_STORAGE_KEY);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
      queryClient.setQueryData(getGetCurrentUserQueryKey(), result);
      return result;
    },
    [queryClient],
  );

  const registerCandidate = useCallback(
    async (body: RegisterBody) => {
      const result = await registerCandidateApi(body);
      try {
        window.localStorage.removeItem(MODULE_STORAGE_KEY);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
      queryClient.setQueryData(getGetCurrentUserQueryKey(), result);
      return result;
    },
    [queryClient],
  );

  const registerClient = useCallback(
    async (body: RegisterClientBody) => {
      const result = await registerClientApi(body);
      try {
        window.localStorage.removeItem(MODULE_STORAGE_KEY);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
      queryClient.setQueryData(getGetCurrentUserQueryKey(), result);
      return result;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      try {
        window.localStorage.removeItem(MODULE_STORAGE_KEY);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
      queryClient.setQueryData(getGetCurrentUserQueryKey(), undefined);
      queryClient.clear();
      setLocation("/login");
    }
  }, [queryClient, setLocation]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        registerCandidate,
        registerClient,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
