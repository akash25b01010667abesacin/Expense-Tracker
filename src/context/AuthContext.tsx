import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { api, setActiveAuthProvider, setInMemoryAuthToken } from '../services/api';
import { supabaseData } from '../services/supabaseData';
import type { UserProfile } from '../types/finance';

export interface RegisterResult {
  requiresEmailConfirmation: boolean;
  message?: string;
}

export interface SupabaseConnectionState {
  configured: boolean;
  connected: boolean;
  schemaReady: boolean;
  statusMessage: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isRecoveryMode: boolean;
  supabaseStatus: SupabaseConnectionState;
  refreshSupabaseStatus: () => Promise<SupabaseConnectionState>;
  login: (email: string, password: string) => Promise<void>;
  register: (
    fullName: string,
    email: string,
    password: string,
    currencyCode?: string
  ) => Promise<RegisterResult>;
  forgotPassword: (email: string, newPassword?: string) => Promise<{ message: string }>;
  completePasswordRecovery: (newPassword: string) => Promise<{ message: string }>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (fullName: string, currencyCode: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseConnectionState>({
    configured: isSupabaseConfigured,
    connected: false,
    schemaReady: false,
    statusMessage: isSupabaseConfigured
      ? 'Checking Supabase project connection...'
      : 'Supabase credentials are not configured.',
  });

  const refreshSupabaseStatus = useCallback(async (): Promise<SupabaseConnectionState> => {
    if (!isSupabaseConfigured || !supabase) {
      const next: SupabaseConnectionState = {
        configured: false,
        connected: false,
        schemaReady: false,
        statusMessage: 'Supabase credentials are not configured.',
      };
      setSupabaseStatus(next);
      return next;
    }
    const check = await supabaseData.checkSchemaStatus();
    const next: SupabaseConnectionState = {
      configured: true,
      connected: check.connected,
      schemaReady: check.schemaReady,
      statusMessage: check.message,
    };
    setSupabaseStatus(next);
    return next;
  }, []);

  useEffect(() => {
    refreshSupabaseStatus();
    if (!supabase) return;

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      if (event === 'TOKEN_REFRESHED' && session?.access_token) {
        setInMemoryAuthToken(session.access_token);
      }
      if (event === 'SIGNED_OUT') {
        setInMemoryAuthToken(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [refreshSupabaseStatus]);

  const hydrateSupabaseUser = async (
    accessToken: string,
    supaUser: {
      id: string;
      email?: string;
      created_at?: string;
      user_metadata?: { full_name?: string; currency_code?: string };
    }
  ) => {
    setActiveAuthProvider('supabase');
    setInMemoryAuthToken(accessToken);
    const rawCur = supaUser.user_metadata?.currency_code;
    const currencyCode =
      rawCur === 'USD' || rawCur === 'EUR' || rawCur === 'GBP' ? rawCur : 'INR';
    const fallbackProfile: UserProfile = {
      userId: supaUser.id,
      email: supaUser.email || '',
      fullName:
        supaUser.user_metadata?.full_name?.trim() ||
        (supaUser.email ? supaUser.email.split('@')[0] : 'FinLedger User'),
      currencyCode,
      createdAt: supaUser.created_at || new Date().toISOString(),
      authProvider: 'supabase',
    };

    const profile = await supabaseData.ensureProfile(fallbackProfile);
    setUser(profile);
    await refreshSupabaseStatus();
  };

  const login = async (email: string, password: string) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          throw new Error(
            'Your email is registered in Supabase Auth, but email confirmation is pending. Check your inbox or disable "Confirm email" in Supabase Authentication -> Providers -> Email.'
          );
        }
        throw new Error(error.message);
      }
      if (!data.session || !data.user) {
        throw new Error('Could not establish a Supabase session.');
      }
      await hydrateSupabaseUser(data.session.access_token, data.user);
      return;
    }

    const res = await api.login(email, password);
    setActiveAuthProvider('demo');
    setInMemoryAuthToken(res.token);
    setUser({ ...res.user, authProvider: 'demo' });
  };

  const register = async (
    fullName: string,
    email: string,
    password: string,
    currencyCode = 'INR'
  ): Promise<RegisterResult> => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            currency_code: currencyCode,
          },
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        throw new Error(error.message);
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('An account with this email already exists in Supabase. Please sign in instead.');
      }
      if (!data.session || !data.user) {
        return {
          requiresEmailConfirmation: true,
          message:
            'Account created and saved in Supabase Auth! Please confirm your email via the inbox link before signing in.',
        };
      }
      await hydrateSupabaseUser(data.session.access_token, data.user);
      return { requiresEmailConfirmation: false };
    }

    const res = await api.register(fullName, email, password, currencyCode);
    setActiveAuthProvider('demo');
    setInMemoryAuthToken(res.token);
    setUser({ ...res.user, authProvider: 'demo' });
    return { requiresEmailConfirmation: false };
  };

  const forgotPassword = async (email: string, newPassword?: string) => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw new Error(error.message);
      return {
        message: 'Password reset link sent via Supabase Auth. Check your email inbox to continue.',
      };
    }
    return api.forgotPassword(email, newPassword || '');
  };

  const completePasswordRecovery = async (newPassword: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    setIsRecoveryMode(false);
    return { message: 'Your Supabase password has been updated. You can now sign in.' };
  };

  const loginDemo = async () => {
    const res = await api.loginDemo();
    setActiveAuthProvider('demo');
    setInMemoryAuthToken(res.token);
    setUser({ ...res.user, authProvider: 'demo' });
  };

  const logout = async () => {
    if (user?.authProvider === 'supabase' && supabase) {
      await supabase.auth.signOut();
    }
    setActiveAuthProvider('demo');
    setInMemoryAuthToken(null);
    setUser(null);
  };

  const updateProfile = async (fullName: string, currencyCode: string) => {
    const updated = await api.updateProfile(fullName, currencyCode);
    setUser({ ...updated, authProvider: user?.authProvider ?? 'demo' });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isRecoveryMode,
        supabaseStatus,
        refreshSupabaseStatus,
        login,
        register,
        forgotPassword,
        completePasswordRecovery,
        loginDemo,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
