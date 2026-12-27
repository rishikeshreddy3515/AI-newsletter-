import { getDb } from './src/lib/firebase';

async function check() {
  const db = getDb();
  const snap = await db.collection('articles').where('has_analysis', '==', true).limit(10).get();
  console.log(
    'Analysis docs sample:',
    snap.docs.map((d) => ({
      id: d.id,
      is_worth_including: d.get('is_worth_including'),
      importance_score: d.get('analysis.importance_score'),
    }))
  );
}

check().catch(console.error);
