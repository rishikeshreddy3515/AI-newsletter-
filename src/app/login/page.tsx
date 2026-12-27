'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import { useAuth } from '@/components/AuthProvider';

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';
  const { setUserProfile } = useAuth();

  return (
    <main className="min-h-[80vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-card border border-border-subtle rounded-3xl p-6 md:p-8 shadow-xl">
        <AuthForm
          onSuccess={(profile) => {
            setUserProfile(profile);
            router.push(profile.onboarding_completed ? nextPath : '/preferences');
            router.refresh();
          }}
        />
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[80vh] flex items-center justify-center p-6 text-text-muted text-sm">
          Loading sign in...
        </main>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
