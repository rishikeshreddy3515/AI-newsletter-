'use client';

import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Loader2, Mail, Lock, User, Sparkles } from 'lucide-react';
import { getClientAuth, googleProvider } from '@/lib/firebase-client';
import type { UserProfile } from '@/lib/brief-store';

interface AuthFormProps {
  onSuccess: (profile: UserProfile) => void;
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet added under Firebase Auth → Settings → Authorized domains.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export default function AuthForm({ onSuccess }: AuthFormProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const exchangeTokenForSession = async (idToken: string): Promise<UserProfile> => {
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = (await res.json()) as { user?: UserProfile; error?: string };
    if (!res.ok || !data.user) {
      throw new Error(data.error || 'Could not establish server session.');
    }
    return data.user;
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setBusy('google');
    try {
      const auth = getClientAuth();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const profile = await exchangeTokenForSession(idToken);
      onSuccess(profile);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy('email');
    try {
      const auth = getClientAuth();
      const cred =
        mode === 'signup'
          ? await createUserWithEmailAndPassword(auth, email.trim(), password)
          : await signInWithEmailAndPassword(auth, email.trim(), password);

      if (mode === 'signup' && name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }

      const idToken = await cred.user.getIdToken(true);
      const profile = await exchangeTokenForSession(idToken);
      onSuccess(profile);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setError('Enter your email address first so we can send a reset link.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy('reset');
    try {
      await sendPasswordResetEmail(getClientAuth(), email.trim());
      setNotice('Password reset link sent. Check your inbox.');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-sage mb-2">
          <Sparkles size={13} /> Personal Brief Access
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
          {mode === 'signin' ? 'Sign in to AI Morning Brief' : 'Create your account'}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          Save stories, customize your AI &amp; Tech topics, and opt into daily 6 AM emails.
        </p>
      </div>

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={busy !== null}
        className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl bg-foreground text-background font-bold text-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
      >
        {busy === 'google' ? (
          <Loader2 size={18} className="animate-spin" />
        ) : (
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1H12v2.98h5.37c-.23 1.47-1.66 4.3-5.37 4.3-3.23 0-5.86-2.68-5.86-5.98s2.63-5.98 5.86-5.98c1.84 0 3.07.78 3.77 1.46l2.57-2.48C16.69 3.86 14.55 3 12 3 6.99 3 2.95 7.03 2.95 12s4.04 9 9.05 9c5.22 0 8.68-3.67 8.68-8.84 0-.6-.06-1.05-.13-1.06z"
            />
          </svg>
        )}
        <span>Continue with Google</span>
      </button>

      <div className="flex items-center gap-3 text-xs text-text-muted font-mono uppercase tracking-widest">
        <div className="h-px flex-1 bg-border-subtle" />
        <span>or email</span>
        <div className="h-px flex-1 bg-border-subtle" />
      </div>

      <form onSubmit={handleEmailSubmit} className="space-y-3.5">
        {mode === 'signup' && (
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-text-muted mb-1.5">
              Name
            </label>
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border-subtle bg-background text-foreground text-sm focus:outline-none focus:border-sage"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-text-muted mb-1.5">
            Email
          </label>
          <div className="relative">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border-subtle bg-background text-foreground text-sm focus:outline-none focus:border-sage"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
              Password
            </label>
            {mode === 'signin' && (
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={busy !== null}
                className="text-xs text-sage hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border-subtle bg-background text-foreground text-sm focus:outline-none focus:border-sage"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400">
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-sage/10 border border-sage/25 text-xs text-sage">
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={busy !== null}
          className="w-full py-3 px-4 rounded-2xl bg-sage text-background font-bold text-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
        >
          {busy === 'email' && <Loader2 size={16} className="animate-spin" />}
          <span>{mode === 'signin' ? 'Sign In with Email' : 'Create Account'}</span>
        </button>
      </form>

      <div className="text-center text-xs text-text-secondary">
        {mode === 'signin' ? (
          <>
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setNotice(null);
              }}
              className="font-bold text-sage hover:underline cursor-pointer"
            >
              Sign up
            </button>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setNotice(null);
              }}
              className="font-bold text-sage hover:underline cursor-pointer"
            >
              Sign in
            </button>
          </>
        )}
      </div>
    </div>
  );
}
