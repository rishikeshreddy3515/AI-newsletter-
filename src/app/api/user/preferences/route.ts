import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/firebase';
import { getOrCreateUserProfile, getSessionUser } from '@/lib/auth-server';
import { INTEREST_BY_ID } from '@/lib/interests';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const profile = await getOrCreateUserProfile(sessionUser);
  return NextResponse.json({ user: profile });
}

export async function POST(request: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = checkRateLimit(`prefs:${sessionUser.uid}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many preference updates. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const body = (await request.json()) as {
      daily_email_enabled?: boolean;
      interests?: string[];
      custom_keywords?: string[];
      onboarding_completed?: boolean;
    };

    const existing = await getOrCreateUserProfile(sessionUser);

    const validInterests = Array.isArray(body.interests)
      ? Array.from(new Set(body.interests.filter((id) => typeof id === 'string' && INTEREST_BY_ID.has(id))))
      : existing.interests;

    const cleanKeywords = Array.isArray(body.custom_keywords)
      ? Array.from(
          new Set(
            body.custom_keywords
              .map((k) => String(k).trim().slice(0, 40))
              .filter((k) => k.length > 1)
          )
        ).slice(0, 15)
      : existing.custom_keywords;

    const dailyEmailEnabled =
      typeof body.daily_email_enabled === 'boolean'
        ? body.daily_email_enabled
        : existing.daily_email_enabled;

    const onboardingCompleted =
      typeof body.onboarding_completed === 'boolean' ? body.onboarding_completed : true;

    const updatedAt = new Date().toISOString();
    const updates = {
      daily_email_enabled: dailyEmailEnabled,
      interests: validInterests,
      custom_keywords: cleanKeywords,
      onboarding_completed: onboardingCompleted,
      updated_at: updatedAt,
    };

    const db = getDb();
    await db.collection('users').doc(sessionUser.uid).update(updates);

    revalidatePath('/');
    revalidatePath('/preferences');
    revalidatePath('/read-later');

    return NextResponse.json({
      user: {
        ...existing,
        ...updates,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save preferences';
    console.error('Preferences update failed:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
