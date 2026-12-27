import Link from 'next/link';
import { getDb } from '@/lib/firebase';
import type { NewsletterDoc } from '@/lib/brief-store';

export const dynamic = 'force-dynamic';

export default async function ArchivePage() {
  let newsletters: Array<Pick<NewsletterDoc, 'id' | 'date' | 'is_sent'>> = [];

  try {
    const db = getDb();
    const snapshot = await db.collection('newsletters').orderBy('date', 'desc').get();
    newsletters = snapshot.docs.map((doc) => {
      const data = doc.data() as Partial<NewsletterDoc>;
      return {
        id: doc.id,
        date: data.date ?? doc.id,
        is_sent: Boolean(data.is_sent),
      };
    });
  } catch (err) {
    console.error('Error loading archive from Firestore:', err);
    return <div>Error loading archive.</div>;
  }

  if (newsletters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <h2 className="text-2xl font-bold mb-2">Archive is empty</h2>
        <p className="text-gray-500">No newsletters have been generated yet.</p>
      </div>
    );
  }

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 pb-24">
      <h1 className="text-3xl font-extrabold mb-8">Newsletter Archive</h1>
      
      <div className="flex flex-col gap-4">
        {newsletters.map((nl) => (
          <Link 
            key={nl.id} 
            href={`/archive/${nl.id}`}
            className="bg-card rounded-2xl p-6 shadow-sm border border-border-subtle hover:border-sage/40 transition flex items-center justify-between"
          >
            <div>
              <h2 suppressHydrationWarning className="text-xl font-bold mb-1">
                {new Date(nl.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </h2>
              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${nl.is_sent ? 'bg-sage/15 text-sage border border-sage/25' : 'bg-card text-text-muted border border-border-subtle'}`}>
                {nl.is_sent ? 'Sent via Email' : 'Draft'}
              </span>
            </div>
            <div className="text-gray-400">→</div>
          </Link>
        ))}
      </div>
    </main>
  );
}
