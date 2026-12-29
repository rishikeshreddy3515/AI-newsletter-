import type { Firestore, CollectionReference, DocumentSnapshot } from 'firebase-admin/firestore';
import { articleKeys, previousDates, recipientKey, snapshotArticles, type ArticleIdentity, type DeliverySnapshot } from './newsletter-dedup';

export function deliveryDays(db: Firestore, email: string) {
  return db.collection('newsletter_deliveries').doc(recipientKey(email)).collection('days');
}

async function getDatedDocs(db: Firestore, collection: CollectionReference, dates: string[]) {
  return db.getAll(...dates.map(date => collection.doc(date)));
}

function readSnapshot(doc: DocumentSnapshot): DeliverySnapshot {
  const ids = doc.get('article_ids');
  const keys = doc.get('article_keys');
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(id => typeof id === 'string' && id.length > 0) ||
      !Array.isArray(keys) || keys.length === 0 || !keys.every(key => typeof key === 'string' && key.length > 0)) {
    throw new Error('Incomplete successful newsletter delivery history');
  }
  return { article_ids: ids, article_keys: keys };
}

/** New receipts are shared across fallback and personalized modes for the same email.
 * Legacy personalized logs have only IDs; resolve the actual article URLs in bulk.
 * For legacy fallback, global archives are NOT delivery receipts. Conservatively
 * exclude possible exposures before the first known receipt for the 14-day transition. */
export async function loadDeliveryHistory(db: Firestore, email: string, today: string, uid?: string) {
  const dates = previousDates(today);
  const ledger = await getDatedDocs(db, deliveryDays(db, email), dates);
  const accepted = ledger.filter(doc => doc.get('email_sent') === true);
  const history = accepted.map(readSnapshot);

  if (uid) {
    const legacy = await getDatedDocs(db, db.collection('users').doc(uid).collection('daily_briefs'), dates);
    const legacyIds = new Set<string>();
    for (const doc of legacy) {
      if (doc.get('email_sent') !== true) continue;
      const ids = doc.get('article_ids');
      if (!Array.isArray(ids) || ids.length === 0 || !ids.every(id => typeof id === 'string' && id.length > 0)) throw new Error('Incomplete legacy personalized history');
      for (const id of ids) legacyIds.add(id);
    }
    if (legacyIds.size) {
      const known = new Set(history.flatMap(h => h.article_ids));
      const missing = [...legacyIds].filter(id => !known.has(id));
      if (missing.length) {
        const docs = await db.getAll(...missing.map(id => db.collection('articles').doc(id)));
        const keys = docs.flatMap(doc => {
          if (!doc.exists) throw new Error('Legacy article history no longer available');
          const urls = articleKeys({ id: doc.id, url: doc.get('url') ?? '', canonical_url: doc.get('canonical_url') ?? null });
          if (!urls.length) throw new Error('Legacy article URL unavailable');
          return urls;
        });
        history.push({ article_ids: missing, article_keys: keys });
      }
    }
  }
  // No reliable recipient-specific records exist for old fallback issues.
  // Prefer a smaller issue over repeating them. Do not label these as sent.
  // Apply only before the earliest recorded new attempt in the rolling transition.
  const knownDates = new Set(ledger.filter(doc => doc.exists).map(doc => doc.id));
  const oldest = [...knownDates].sort()[0] ?? today;
  const couldBeLegacyFallback = !uid || email.trim().toLowerCase() === process.env.NEWSLETTER_TO_EMAIL?.trim().toLowerCase();
  const unknownDates = couldBeLegacyFallback ? dates.filter(date => date < oldest) : [];
  if (unknownDates.length) {
    const archives = await getDatedDocs(db, db.collection('newsletters'), unknownDates);
    const possible: ArticleIdentity[] = [];
    for (const doc of archives) {
      if (!doc.exists) continue;
      const groups = doc.get('content_json');
      if (!groups || typeof groups !== 'object' || Array.isArray(groups)) throw new Error('Legacy newsletter archive unavailable');
      for (const articles of Object.values(groups)) {
        if (!Array.isArray(articles)) throw new Error('Invalid legacy newsletter archive');
        for (const article of articles) {
          if (!article || typeof article.id !== 'string' || typeof article.url !== 'string') throw new Error('Invalid legacy newsletter article');
          possible.push(article);
        }
      }
    }
    if (possible.length) history.push(snapshotArticles(possible));
  }
  return history;
}
