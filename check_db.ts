import { getDb } from './src/lib/firebase';

async function check() {
  const db = getDb();
  const [sources, articles, newsletters] = await Promise.all([
    db.collection('sources').count().get(),
    db.collection('articles').count().get(),
    db.collection('newsletters').count().get(),
  ]);
  console.log('Firestore counts:', {
    sources: sources.data().count,
    articles: articles.data().count,
    newsletters: newsletters.data().count,
  });
}

check().catch(console.error);
