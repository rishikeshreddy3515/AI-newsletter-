import { createHash } from 'node:crypto';

export type ArticleIdentity = { id: string; url: string; canonical_url?: string | null; publication_date?: string };
export type DeliverySnapshot = { article_ids: string[]; article_keys: string[] };
const DAY = 86_400_000;
export const HISTORY_DAYS = 14;

export function normalizeArticleUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    url.hash = '';
    for (const name of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(name) || /^(fbclid|gclid|msclkid|mc_cid|mc_eid|igshid)$/i.test(name)) url.searchParams.delete(name);
    }
    url.searchParams.sort();
    return url.hostname.toLowerCase().replace(/^www\./, '') + (url.port ? ':' + url.port : '') +
      (url.pathname.replace(/\/+$/, '') || '/') + url.search;
  } catch {
    return null;
  }
}

export function articleKeys(article: ArticleIdentity): string[] {
  return [...new Set([article.url, article.canonical_url ?? ''].map(normalizeArticleUrl).filter((v): v is string => v !== null))];
}

export function snapshotArticles(articles: ArticleIdentity[]): DeliverySnapshot {
  return {
    article_ids: [...new Set(articles.map(a => a.id))],
    article_keys: [...new Set(articles.flatMap(articleKeys))],
  };
}

export function recipientKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

export function previousDates(today: string): string[] {
  const start = Date.parse(today + 'T00:00:00Z');
  if (!Number.isFinite(start)) throw new Error('Invalid newsletter date');
  return Array.from({ length: HISTORY_DAYS }, (_, i) => new Date(start - (i + 1) * DAY).toISOString().slice(0, 10));
}

/** Exclude previously accepted email items and duplicate variants within this edition.
 * Keep ranking within freshness bands; never pad with already emailed items. */
export function selectUnseen<T extends ArticleIdentity>(ranked: T[], history: DeliverySnapshot[], limit: number, now = Date.now()): T[] {
  const ids = new Set(history.flatMap(h => h.article_ids));
  const keys = new Set(history.flatMap(h => h.article_keys));
  const unique: T[] = [];
  const fresh = (a: T) => {
    const date = Date.parse(a.publication_date ?? '');
    return date >= now - 2 * DAY && date <= now;
  };
  const ordered = [...ranked.filter(fresh), ...ranked.filter(a => !fresh(a))];
  for (const article of ordered) {
    const urls = articleKeys(article);
    if (!article.id || urls.length === 0 || ids.has(article.id) || urls.some(k => keys.has(k))) continue;
    unique.push(article);
    ids.add(article.id);
    urls.forEach(k => keys.add(k));
    if (unique.length >= limit) break;
  }
  return unique;
}
