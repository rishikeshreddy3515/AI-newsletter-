import crypto from 'node:crypto';
import { unstable_cache } from 'next/cache';
import { getDb } from './firebase';

export interface ArticleAnalysisData {
  category: string;
  importance_score: number;
  novelty_score: number;
  technical_relevance_score: number;
  research_value_score: number;
  industry_impact_score: number;
  short_headline: string;
  one_sentence_summary: string;
  detailed_summary: string;
  why_it_matters: string;
  key_technical_details: string;
  editorial_comment: string | null;
  related_topics: string[];
  is_worth_including: boolean;
  created_at: string;
}

export interface ArticleStatusData {
  status: 'unread' | 'read' | 'read_later' | 'archived';
  is_read: boolean;
  is_saved: boolean;
  updated_at: string;
}

export interface ArticleDoc {
  id: string;
  source_id: string;
  source_name: string;
  title: string;
  url: string;
  author: string | null;
  description: string | null;
  category: string | null;
  publication_date: string;
  ingestion_date: string;
  canonical_url: string | null;
  image_url: string | null;
  has_analysis: boolean;
  is_worth_including: boolean;
  is_read: boolean;
  is_saved: boolean;
  status_updated_at: string | null;
  analysis: ArticleAnalysisData | null;
  status: ArticleStatusData | null;
}

export interface ArticleView {
  id: string;
  source_id: string;
  source: { name: string };
  title: string;
  url: string;
  author: string | null;
  description: string | null;
  category: string | null;
  publication_date: string;
  ingestion_date: string;
  canonical_url: string | null;
  image_url: string | null;
  analysis: ArticleAnalysisData[];
  status: ArticleStatusData[];
}

export interface SourceDoc {
  id: string;
  name: string;
  url: string | null;
  rss_url: string;
  category: string;
  priority: number;
  is_active: boolean;
  created_at: string;
}

export interface NewsletterDoc {
  id: string;
  date: string;
  content_json: Record<string, ArticleView[]>;
  html_content: string;
  is_sent: boolean;
  created_at: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  display_name: string | null;
  photo_url: string | null;
  onboarding_completed: boolean;
  daily_email_enabled: boolean;
  interests: string[];
  custom_keywords: string[];
  inferred_interests: Record<string, number>;
  created_at: string;
  updated_at: string;
}

/** Deterministic Firestore document ID from article URL for deduplication. */
export function articleDocId(url: string): string {
  return crypto.createHash('sha256').update(url.trim()).digest('hex');
}

function stripRawHtmlSnippet(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return plain ? plain.slice(0, 320) : null;
}

/**
 * Converts a Firestore article doc into a trimmed UI-safe ArticleView.
 * Never leaks raw HTML description blobs or legacy global status records.
 */
export function toArticleView(id: string, data: Partial<ArticleDoc>): ArticleView {
  const analysis: ArticleAnalysisData | null = data.analysis
    ? {
        ...data.analysis,
        key_technical_details: '',
      }
    : null;

  return {
    id,
    source_id: data.source_id ?? '',
    source: { name: data.source_name || 'Unknown Source' },
    title: data.title ?? '',
    url: data.url ?? '',
    author: data.author ?? null,
    description: analysis ? null : stripRawHtmlSnippet(data.description),
    category: data.category ?? null,
    publication_date: data.publication_date ?? new Date(0).toISOString(),
    ingestion_date: data.ingestion_date ?? new Date(0).toISOString(),
    canonical_url: data.canonical_url ?? null,
    image_url: data.image_url ?? null,
    analysis: analysis ? [analysis] : [],
    status: [],
  };
}

/**
 * Fetches worthy analyzed articles from the past `days` days (bounded to 80 docs),
 * sorted by combined importance + novelty score descending.
 */
export async function getWorthyRecentArticles(days = 7): Promise<ArticleView[]> {
  const db = getDb();
  const cutoffIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const snapshot = await db
    .collection('articles')
    .where('is_worth_including', '==', true)
    .where('publication_date', '>=', cutoffIso)
    .orderBy('publication_date', 'desc')
    .limit(80)
    .get();

  return snapshot.docs
    .map((doc) => toArticleView(doc.id, doc.data() as ArticleDoc))
    .filter((a) => a.analysis[0]?.is_worth_including)
    .sort((a, b) => {
      const scoreA = (a.analysis[0]?.importance_score || 0) + (a.analysis[0]?.novelty_score || 0);
      const scoreB = (b.analysis[0]?.importance_score || 0) + (b.analysis[0]?.novelty_score || 0);
      return scoreB - scoreA;
    });
}

export async function getActiveSourcesCount(): Promise<number> {
  const db = getDb();
  const snap = await db.collection('sources').where('is_active', '==', true).count().get();
  return snap.data().count;
}

export const getCachedWorthyRecentArticles = unstable_cache(
  async (days = 7) => getWorthyRecentArticles(days),
  ['brief-worthy-recent-articles'],
  { revalidate: 300, tags: ['brief-articles'] }
);

export const getCachedActiveSourcesCount = unstable_cache(
  async () => getActiveSourcesCount(),
  ['brief-active-sources-count'],
  { revalidate: 300, tags: ['brief-sources'] }
);

/**
 * Overlays user-specific read/saved state from `users/{uid}/article_status`
 * onto a list of articles.
 */
export async function applyUserArticleStatuses(
  uid: string,
  articles: ArticleView[]
): Promise<ArticleView[]> {
  if (articles.length === 0) return articles;
  const db = getDb();
  const refs = articles.map((a) =>
    db.collection('users').doc(uid).collection('article_status').doc(a.id)
  );
  const snaps = await db.getAll(...refs);

  return articles.map((article, idx) => {
    const snap = snaps[idx];
    if (!snap.exists) {
      return { ...article, status: [] };
    }
    const st = snap.data() as ArticleStatusData;
    return {
      ...article,
      status: [st],
    };
  });
}
