import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserDTO } from '../../../shared/types';
import { api } from '../api/client';

interface AuthContextValue {
  user: UserDTO | null;
  loading: boolean;
  authModalOpen: boolean;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  authReason: string | null;
  login: (email: string, password: string) => Promise<UserDTO>;
  register: (input: { name: string; email: string; password: string; ward?: string }) => Promise<UserDTO>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.auth
      .me()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthReason(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email, password });
    setUser(res.user);
    setAuthModalOpen(false);
    setAuthReason(null);
    return res.user;
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; ward?: string }) => {
      const res = await api.auth.register(input);
      setUser(res.user);
      setAuthModalOpen(false);
      setAuthReason(null);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        authReason,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
