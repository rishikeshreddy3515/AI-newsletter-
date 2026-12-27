'use server'

import { revalidatePath } from 'next/cache';
import type { DocumentReference } from 'firebase-admin/firestore';
import { getDb, getFieldValue } from '@/lib/firebase';
import { getSessionUser } from '@/lib/auth-server';
import { toArticleView, type ArticleDoc, type ArticleStatusData } from '@/lib/brief-store';
import { detectArticleInterestIds } from '@/lib/interests';

const FIRESTORE_BATCH_LIMIT = 450;

async function commitBatchedUpdates(
  entries: Array<{ ref: DocumentReference; data: Record<string, unknown> }>
) {
  if (entries.length === 0) return;
  const db = getDb();

  for (let i = 0; i < entries.length; i += FIRESTORE_BATCH_LIMIT) {
    const batch = db.batch();
    for (const entry of entries.slice(i, i + FIRESTORE_BATCH_LIMIT)) {
      batch.update(entry.ref, entry.data);
    }
    await batch.commit();
  }
}

export async function removeSavedArticle(articleId: string) {
  await updateArticleStatus(articleId, { is_saved: false });
  revalidatePath('/read-later');
  revalidatePath('/');
}

export async function revalidateReadingRoutes() {
  revalidatePath('/read-later');
  revalidatePath('/');
}

const VALID_ARTICLE_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export async function updateArticleStatus(
  articleId: string,
  updates: { is_read?: boolean; is_saved?: boolean }
) {
  try {
    if (!VALID_ARTICLE_ID_REGEX.test(articleId)) {
      return { success: false, error: 'Invalid article ID' };
    }
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return { success: false, unauthenticated: true, error: 'Sign in to sync reading progress.' };
    }

    const db = getDb();
    const userRef = db.collection('users').doc(sessionUser.uid);
    const statusRef = userRef.collection('article_status').doc(articleId);

    let newlyPositiveWeight = 0;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(statusRef);
      const existing = snap.exists ? (snap.data() as Partial<ArticleStatusData>) : undefined;

      const prevRead = Boolean(existing?.is_read);
      const prevSaved = Boolean(existing?.is_saved);

      const isRead = updates.is_read !== undefined ? updates.is_read : prevRead;
      const isSaved = updates.is_saved !== undefined ? updates.is_saved : prevSaved;
      const status: ArticleStatusData['status'] = isSaved
        ? 'read_later'
        : isRead
          ? 'read'
          : 'unread';
      const updatedAt = new Date().toISOString();

      if (updates.is_read && !prevRead) newlyPositiveWeight += 1;
      if (updates.is_saved && !prevSaved) newlyPositiveWeight += 2;

      tx.set(statusRef, {
        article_id: articleId,
        status,
        is_read: isRead,
        is_saved: isSaved,
        updated_at: updatedAt,
      });
    });

    // Learn user's AI/Tech topic affinity automatically from reads & bookmarks
    if (newlyPositiveWeight > 0) {
      const articleSnap = await db.collection('articles').doc(articleId).get();
      if (articleSnap.exists) {
        const view = toArticleView(articleSnap.id, articleSnap.data() as ArticleDoc);
        const interestIds = detectArticleInterestIds(view);
        if (interestIds.length > 0) {
          const affinityUpdates: Record<string, unknown> = {
            updated_at: new Date().toISOString(),
          };
          for (const interestId of interestIds) {
            affinityUpdates[`inferred_interests.${interestId}`] =
              getFieldValue().increment(newlyPositiveWeight);
          }
          await userRef.set(affinityUpdates, { merge: true });
        }
      }
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('Firestore update status notice:', message);
    return { success: false, error: message };
  }
}

export async function wipeSavedArticles() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return { success: false, error: 'Sign in required' };
    }

    const db = getDb();
    const snapshot = await db
      .collection('users')
      .doc(sessionUser.uid)
      .collection('article_status')
      .where('is_saved', '==', true)
      .get();
    const updatedAt = new Date().toISOString();

    const entries = snapshot.docs.map((doc) => {
      const data = doc.data() as Partial<ArticleStatusData>;
      const isRead = Boolean(data.is_read);
      return {
        ref: doc.ref,
        data: {
          is_saved: false,
          status: isRead ? 'read' : 'unread',
          updated_at: updatedAt,
        },
      };
    });

    await commitBatchedUpdates(entries);
    revalidatePath('/read-later');
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('Firestore unreachable during wipeSavedArticles:', message);
    return { success: false, error: message };
  }
}

export async function cleanupDatabase() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return { success: true };
    }

    const db = getDb();
    const statusCol = db.collection('users').doc(sessionUser.uid).collection('article_status');
    const now = new Date();

    // 1 Day Ago — clear stale read states only (never auto-delete user's Saved for Later bookmarks)
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const staleReadSnap = await statusCol
      .where('is_read', '==', true)
      .where('updated_at', '<', oneDayAgo)
      .get();

    const updatedAt = now.toISOString();
    const entries = staleReadSnap.docs.map((doc) => {
      const data = doc.data() as Partial<ArticleStatusData>;
      const nextSaved = Boolean(data.is_saved);
      const nextStatus: ArticleStatusData['status'] = nextSaved ? 'read_later' : 'unread';

      return {
        ref: doc.ref,
        data: {
          is_read: false,
          is_saved: nextSaved,
          status: nextStatus,
          updated_at: updatedAt,
        },
      };
    });

    await commitBatchedUpdates(entries);
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('Firestore unreachable during cleanupDatabase:', message);
    return { success: false, error: message };
  }
}
