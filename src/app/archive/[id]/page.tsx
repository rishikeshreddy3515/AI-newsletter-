import Link from 'next/link';
import { getDb } from '@/lib/firebase';
import type { NewsletterDoc } from '@/lib/brief-store';
import { sanitizeHtmlNewsletter } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';

const VALID_ID_REGEX = /^[a-zA-Z0-9-]{4,64}$/;

export default async function ArchiveDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  const { id } = await Promise.resolve(params);

  let newsletter: NewsletterDoc | null = null;
  if (VALID_ID_REGEX.test(id)) {
    try {
      const db = getDb();
      const snap = await db.collection('newsletters').doc(id).get();
      if (snap.exists) {
        newsletter = snap.data() as NewsletterDoc;
      }
    } catch (err) {
      console.error('Error loading newsletter detail:', err);
    }
  }

  if (!newsletter) {
    return <div>Newsletter not found.</div>;
  }

  const safeHtml = sanitizeHtmlNewsletter(newsletter.html_content);

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 pb-24">
      <Link href="/archive" className="text-sage hover:underline mb-6 inline-block">
        ← Back to Archive
      </Link>

      <div className="bg-card rounded-3xl p-6 md:p-10 shadow-xl border border-border-subtle">
        <div
          className="prose dark:prose-invert max-w-none newsletter-content"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </div>
    </main>
  );
}
