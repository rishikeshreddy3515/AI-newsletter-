import { NextResponse } from 'next/server';
import Parser from 'rss-parser';
import { getDb } from '@/lib/firebase';
import { isCronAuthorized } from '@/lib/cron-auth';
import { articleDocId, type ArticleDoc, type SourceDoc } from '@/lib/brief-store';

export const dynamic = 'force-dynamic';

const parser = new Parser({
  customFields: {
    item: ['author', 'creator', 'description', 'content:encoded', 'pubDate', 'enclosure', 'media:content'],
  },
});

export const maxDuration = 300; // Allow Vercel up to 5 minutes

const FIRESTORE_BATCH_LIMIT = 450;

async function runIngest(request: Request) {
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getDb();

    // 1. Fetch active sources
    const sourcesSnap = await db
      .collection('sources')
      .where('is_active', '==', true)
      .get();

    const sources = sourcesSnap.docs.map((doc) => ({
      ...(doc.data() as SourceDoc),
      id: doc.id,
    }));

    let totalIngested = 0;
    const errors: string[] = [];

    // 2. Fetch and parse each RSS feed
    for (const source of sources) {
      try {
        const feed = await parser.parseURL(source.rss_url);
        const candidates = new Map<string, ArticleDoc>();

        for (const item of feed.items) {
          if (!item.title || !item.link) continue;

          const pubDate = item.pubDate || item.isoDate || new Date().toISOString();
          // Skip if older than 7 days to save processing
          const ageInDays = (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60 * 24);
          if (ageInDays > 7) continue;

          const title = item.title.trim();
          const url = item.link.trim();
          const author = item.creator || item.author || null;
          const description = item['content:encoded'] || item.content || item.description || null;

          // Try to find an image
          let imageUrl: string | null = null;
          if (item.enclosure && item.enclosure.url && item.enclosure.type?.startsWith('image/')) {
            imageUrl = item.enclosure.url;
          } else if (item['media:content'] && item['media:content'].$) {
            imageUrl = item['media:content'].$.url;
          } else if (description) {
            const imgMatch = description.match(/<img[^>]+src="([^">]+)"/);
            if (imgMatch && imgMatch[1]) {
              imageUrl = imgMatch[1];
            }
          }

          const docId = articleDocId(url);
          if (!candidates.has(docId)) {
            candidates.set(docId, {
              id: docId,
              source_id: source.id,
              source_name: source.name,
              title,
              url,
              author,
              description,
              image_url: imageUrl,
              category: source.category,
              publication_date: new Date(pubDate).toISOString(),
              ingestion_date: new Date().toISOString(),
              canonical_url: url,
              has_analysis: false,
              is_worth_including: false,
              is_read: false,
              is_saved: false,
              status_updated_at: null,
              analysis: null,
              status: null,
            });
          }
        }

        const candidateEntries = Array.from(candidates.entries());
        if (candidateEntries.length === 0) continue;

        const refs = candidateEntries.map(([docId]) => db.collection('articles').doc(docId));
        const existingDocs = await db.getAll(...refs);

        const newDocs = candidateEntries.filter((_, idx) => !existingDocs[idx].exists);

        for (let i = 0; i < newDocs.length; i += FIRESTORE_BATCH_LIMIT) {
          const batch = db.batch();
          for (const [docId, docData] of newDocs.slice(i, i + FIRESTORE_BATCH_LIMIT)) {
            batch.create(db.collection('articles').doc(docId), docData);
          }
          await batch.commit();
          totalIngested += newDocs.slice(i, i + FIRESTORE_BATCH_LIMIT).length;
        }
      } catch (feedErr: unknown) {
        const msg = feedErr instanceof Error ? feedErr.message : String(feedErr);
        console.error(`Error processing feed ${source.name}:`, feedErr);
        errors.push(`Source ${source.name}: ${msg}`);
      }
    }

    return NextResponse.json({
      success: true,
      ingested: totalIngested,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Ingestion pipeline failed:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return runIngest(request);
}

export async function GET(request: Request) {
  return runIngest(request);
}
