import { getDb } from './src/lib/firebase';

async function runTestQuery() {
  console.log('Testing connection to Firestore...');
  const db = getDb();

  const [countSnap, sampleSnap] = await Promise.all([
    db.collection('articles').count().get(),
    db.collection('articles').orderBy('publication_date', 'desc').limit(5).get(),
  ]);

  console.log(`Successfully fetched articles! Total count: ${countSnap.data().count}`);
  console.log(
    'Preview articles:',
    sampleSnap.docs.map((d) => ({
      id: d.id,
      title: d.get('title'),
      category: d.get('category'),
      publication_date: d.get('publication_date'),
    }))
  );
}

runTestQuery().catch(console.error);
