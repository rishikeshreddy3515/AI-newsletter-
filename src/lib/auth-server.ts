import { cookies } from 'next/headers';
import { getAdminAuth, getDb } from './firebase';
import type { UserProfile } from './brief-store';

export const SESSION_COOKIE_NAME = '__session';
export const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export interface VerifiedSessionUser {
  uid: string;
  email: string;
  name: string | null;
  picture: string | null;
}

export async function getSessionUser(): Promise<VerifiedSessionUser | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!sessionCookie) return null;

    const decoded = await getAdminAuth().verifySessionCookie(sessionCookie, true);
    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: typeof decoded.name === 'string' ? decoded.name : null,
      picture: typeof decoded.picture === 'string' ? decoded.picture : null,
    };
  } catch {
    return null;
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getDb();
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return null;
  return snap.data() as UserProfile;
}

export async function getOrCreateUserProfile(
  sessionUser: VerifiedSessionUser
): Promise<UserProfile> {
  const db = getDb();
  const ref = db.collection('users').doc(sessionUser.uid);
  const snap = await ref.get();
  const nowIso = new Date().toISOString();

  if (snap.exists) {
    const existing = snap.data() as UserProfile;
    const needsSync =
      (sessionUser.email && sessionUser.email !== existing.email) ||
      (sessionUser.name && sessionUser.name !== existing.display_name) ||
      (sessionUser.picture && sessionUser.picture !== existing.photo_url);

    if (needsSync) {
      const updatedFields = {
        email: sessionUser.email || existing.email,
        display_name: sessionUser.name ?? existing.display_name,
        photo_url: sessionUser.picture ?? existing.photo_url,
        updated_at: nowIso,
      };
      await ref.update(updatedFields);
      return { ...existing, ...updatedFields };
    }
    return existing;
  }

  const profile: UserProfile = {
    uid: sessionUser.uid,
    email: sessionUser.email,
    display_name: sessionUser.name,
    photo_url: sessionUser.picture,
    onboarding_completed: false,
    daily_email_enabled: false,
    interests: [],
    custom_keywords: [],
    inferred_interests: {},
    created_at: nowIso,
    updated_at: nowIso,
  };

  await ref.set(profile);
  return profile;
}
