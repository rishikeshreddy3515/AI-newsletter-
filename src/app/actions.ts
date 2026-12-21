'use server'

import { supabaseAdmin } from '@/lib/supabase';
import { revalidatePath } from 'next/cache';

export async function removeSavedArticle(articleId: string) {
  await updateArticleStatus(articleId, { is_saved: false });
  revalidatePath('/read-later');
  revalidatePath('/');
}

export async function revalidateReadingRoutes() {
  revalidatePath('/read-later');
  revalidatePath('/');
}

export async function updateArticleStatus(
  articleId: string, 
  updates: { is_read?: boolean; is_saved?: boolean }
) {
  try {
    const { data: existing } = await supabaseAdmin
      .from('user_article_status')
      .select('is_read, is_saved')
      .eq('article_id', articleId)
      .retry(false)
      .abortSignal(AbortSignal.timeout(3000))
      .maybeSingle();

    const newStatus = {
      article_id: articleId,
      is_read: updates.is_read !== undefined ? updates.is_read : (existing?.is_read || false),
      is_saved: updates.is_saved !== undefined ? updates.is_saved : (existing?.is_saved || false),
      status: updates.is_saved ? 'read_later' : (updates.is_read ? 'read' : 'unread')
    };

    const { error } = await supabaseAdmin
      .from('user_article_status')
      .upsert(newStatus, { onConflict: 'article_id' })
      .abortSignal(AbortSignal.timeout(3000));
      
    if (error) {
      console.warn('Supabase update status notice:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('Supabase unreachable or offline:', err?.message);
    return { success: false, error: err?.message };
  }
}

export async function wipeSavedArticles() {
  try {
    const { error } = await supabaseAdmin
      .from('user_article_status')
      .delete()
      .eq('is_saved', true)
      .abortSignal(AbortSignal.timeout(3000));

    if (error) {
      console.error('Error wiping saved articles:', error);
      return { success: false, error: error.message };
    }
    revalidatePath('/read-later');
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    console.warn('Supabase unreachable during wipeSavedArticles:', err?.message);
    return { success: false, error: err?.message };
  }
}

export async function cleanupDatabase() {
  try {
    const now = new Date();
    
    // 1 Day Ago
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    
    // Last Sunday Midnight
    const lastSunday = new Date(now);
    lastSunday.setDate(lastSunday.getDate() - lastSunday.getDay());
    lastSunday.setHours(0, 0, 0, 0);
    const lastSundayStr = lastSunday.toISOString();

    const [{ error: readError }, { error: savedError }] = await Promise.all([
      supabaseAdmin
        .from('user_article_status')
        .delete()
        .eq('is_read', true)
        .lt('updated_at', oneDayAgo)
        .abortSignal(AbortSignal.timeout(3000)),
      supabaseAdmin
        .from('user_article_status')
        .delete()
        .eq('is_saved', true)
        .lt('updated_at', lastSundayStr)
        .abortSignal(AbortSignal.timeout(3000)),
    ]);

    if (readError || savedError) {
      console.warn('Database cleanup notice:', (readError || savedError)?.message);
      return { success: false, error: (readError || savedError)?.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('Supabase unreachable during cleanupDatabase:', err?.message);
    return { success: false, error: err?.message };
  }
}
