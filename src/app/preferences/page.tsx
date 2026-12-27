import Link from 'next/link';
import { ArrowLeft, LogIn, SlidersHorizontal } from 'lucide-react';
import { getOrCreateUserProfile, getSessionUser } from '@/lib/auth-server';
import PreferencesEditor from '@/components/PreferencesEditor';

export const dynamic = 'force-dynamic';

export default async function PreferencesPage() {
  const sessionUser = await getSessionUser();

  if (!sessionUser) {
    return (
      <main className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground mb-3">
          Sign in to customize your Morning Brief
        </h1>
        <p className="text-text-secondary max-w-md mb-8 text-sm">
          Choose your AI &amp; Tech interests and opt in to daily morning email updates after signing in.
        </p>
        <Link
          href="/login?next=/preferences"
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-foreground text-background font-bold text-xs uppercase tracking-widest shadow-lg hover:scale-105 transition-transform"
        >
          <LogIn size={15} /> Sign In
        </Link>
      </main>
    );
  }

  const profile = await getOrCreateUserProfile(sessionUser);

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 pb-24">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono tracking-widest text-text-muted hover:text-sage transition-colors mb-6 uppercase"
      >
        <ArrowLeft size={14} /> Back to Brief
      </Link>

      <div className="mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sage/10 border border-sage/25 text-sage text-xs font-mono font-bold uppercase tracking-widest mb-3">
          <SlidersHorizontal size={12} /> Personalization
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
          Brief &amp; Email Preferences
        </h1>
        <p className="text-text-secondary text-sm mt-2">
          Manage your morning email reminder and AI &amp; Tech focus areas.
        </p>
      </div>

      <div className="bg-card border border-border-subtle rounded-3xl p-6 md:p-8 shadow-sm">
        <PreferencesEditor initialUser={profile} />
      </div>
    </main>
  );
}
