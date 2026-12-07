import type React from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { UserProfile } from '../types';
import { storage } from '../services/storage';
import { supabaseConfigured } from '../config/supabasePublic';
import { identityFromGoogleCredential, requestGoogleIdentity, signOutGoogle } from '../services/googleSignIn';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  signIn: (email: string, pass: string) => Promise<void>;
  signUp: (email: string, pass: string, nickname: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  acceptGoogleCredential: (jwt: string) => Promise<void>;
  signInAnonymously: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateTheme: (theme: 'light' | 'dark' | 'auto') => Promise<void>;
  updateNickname: (nickname: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const initAuth = useCallback(async () => {
    try {
      const session = await storage.getActiveSession();
      if (session) {
        setUser(session);
      } else {
        // Auto sign in as guest on first load for friction-free UX
        const guest = await storage.signInAnonymously();
        setUser(guest);
      }
    } catch (err) {
      console.error('Auth initialization error', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const signIn = async (email: string, pass: string) => {
    const loggedIn = await storage.signIn(email, pass);
    setUser(loggedIn);
  };

  const signUp = async (email: string, pass: string, nickname: string) => {
    const newUser = await storage.signUp(email, pass, nickname);
    setUser(newUser);
  };

  const signInWithGoogle = useCallback(async () => {
    const identity = await requestGoogleIdentity();
    setUser(await storage.signInWithGoogle(identity));
  }, []);

  const acceptGoogleCredential = useCallback(async (jwt: string) => {
    const identity = await identityFromGoogleCredential(jwt);
    setUser(await storage.signInWithGoogle(identity));
  }, []);

  const signInAnonymously = async () => {
    const guest = await storage.signInAnonymously();
    setUser(guest);
  };

  const endCloudSession = async () => {
    if (!supabaseConfigured()) return;
    const { closeAdminSession } = await import('../services/cloud/session');
    await closeAdminSession();
  };

  const signOut = async () => {
    await signOutGoogle();
    await endCloudSession();
    await storage.signOut();
    const guest = await storage.signInAnonymously();
    setUser(guest);
  };

  const deleteAccount = async () => {
    if (!user) return;
    await signOutGoogle();
    await endCloudSession();
    await storage.deleteAccount(user.uid);
    const guest = await storage.signInAnonymously();
    setUser(guest);
  };

  const updateTheme = async (theme: 'light' | 'dark' | 'auto') => {
    if (!user) return;
    const updated = await storage.updateProfile(user.uid, { theme });
    setUser(updated);
  };

  const updateNickname = async (nickname: string) => {
    if (!user) return;
    const updated = await storage.updateProfile(user.uid, { nickname });
    setUser(updated);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        signIn,
        signUp,
        signInWithGoogle,
        acceptGoogleCredential,
        signInAnonymously,
        signOut,
        deleteAccount,
        updateTheme,
        updateNickname
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
};
