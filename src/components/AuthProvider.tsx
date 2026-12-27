'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { X, Sparkles } from 'lucide-react';
import type { UserProfile } from '@/lib/brief-store';
import { getClientAuth } from '@/lib/firebase-client';
import AuthForm from './AuthForm';
import PreferencesEditor from './PreferencesEditor';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  setUserProfile: (profile: UserProfile | null) => void;
  refreshSession: () => Promise<UserProfile | null>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  authModalOpen: false,
  openAuthModal: () => {},
  closeAuthModal: () => {},
  setUserProfile: () => {},
  refreshSession: async () => null,
  signOutUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const refreshSession = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = (await res.json()) as { user?: UserProfile | null };
      const profile = data.user ?? null;
      setUser(profile);
      return profile;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ user?: UserProfile | null }>) : { user: null }))
      .then((data) => {
        if (!cancelled) {
          setUser(data.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      const auth = getClientAuth();
      await signOut(auth).catch(() => {});
    } catch {
      // Ignore client SDK init errors if env vars are absent during SSR
    }
    await fetch('/api/auth/session', { method: 'DELETE' });
    setUser(null);
    setOnboardingDismissed(false);
    router.refresh();
  }, [router]);

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const showOnboardingModal =
    Boolean(user) &&
    !user?.onboarding_completed &&
    !onboardingDismissed &&
    pathname !== '/preferences' &&
    pathname !== '/login';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        setUserProfile: setUser,
        refreshSession,
        signOutUser,
      }}
    >
      {children}

      {authModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to AI Morning Brief"
        >
          <div className="relative w-full max-w-md bg-card border border-border-subtle rounded-3xl p-6 md:p-8 shadow-2xl">
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close sign in dialog"
              className="absolute top-4 right-4 p-2 rounded-full text-text-muted hover:text-foreground hover:bg-surface-active transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <AuthForm
              onSuccess={(profile) => {
                setUser(profile);
                setAuthModalOpen(false);
                setOnboardingDismissed(false);
                router.refresh();
              }}
            />
          </div>
        </div>
      )}

      {showOnboardingModal && user && (
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Personalize your AI Morning Brief"
        >
          <div className="relative w-full max-w-2xl bg-card border border-border-subtle rounded-3xl p-6 md:p-8 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setOnboardingDismissed(true)}
              aria-label="Skip for now"
              className="absolute top-4 right-4 p-2 rounded-full text-text-muted hover:text-foreground hover:bg-surface-active transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-sage mb-2">
              <Sparkles size={14} /> Welcome, {user.display_name || user.email}
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground mb-2">
              Tailor Your Morning Brief
            </h2>
            <p className="text-sm text-text-secondary mb-6">
              Set your morning email preference and pick the AI &amp; Tech areas you care about most.
            </p>

            <PreferencesEditor
              initialUser={user}
              submitLabel="Save & Personalize My Brief"
              onSaved={(updated) => {
                setUser(updated);
                setOnboardingDismissed(true);
                router.refresh();
              }}
            />
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
