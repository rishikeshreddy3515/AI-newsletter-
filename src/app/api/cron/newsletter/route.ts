import { NextResponse } from 'next/server';
import { getDb } from '@/lib/firebase';
import { resend } from '@/lib/resend';
import { isCronAuthorized } from '@/lib/cron-auth';
import { getWorthyRecentArticles, type ArticleView, type UserProfile } from '@/lib/brief-store';
import { INTEREST_BY_ID, rankArticlesForUser } from '@/lib/interests';
import { generatePersonalizedIntro, renderNewsletterHtml } from '@/lib/personalized-email';
import { recipientKey, selectUnseen, snapshotArticles } from '@/lib/newsletter-dedup';
import { deliveryDays, loadDeliveryHistory } from '@/lib/newsletter-history';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const EMAIL_BATCH_CONCURRENCY = 5;

function groupByCategory<T extends ArticleView>(articles: T[]): Record<string, T[]> {
  const grouped: Record<string, T[]> = {};
  for (const article of articles) {
    const cat = article.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(article);
  }
  return grouped;
}

function getInterestCacheKey(user: UserProfile): string {
  const interests = [...(user.interests ?? [])].sort().join(',');
  const keywords = [...(user.custom_keywords ?? [])].map((k) => k.toLowerCase()).sort().join(',');
  return `${interests}|${keywords}`;
}

async function runNewsletter(request: Request) {
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getDb();
    const todayDate = new Date().toISOString().split('T')[0];
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://ai-newsletter-iota.vercel.app';
    const fromEmail = process.env.NEWSLETTER_FROM_EMAIL || 'onboarding@resend.dev';

    const recentWorthy = await getWorthyRecentArticles(7);
    if (recentWorthy.length === 0) {
      return NextResponse.json({ message: 'No worthy articles found for today.' });
    }

    // 1. Ensure today's global archive newsletter doc exists
    const globalArticles = recentWorthy.slice(0, 12);
    const newsletterRef = db.collection('newsletters').doc(todayDate);
    const existingGlobal = await newsletterRef.get();

    if (!existingGlobal.exists) {
      const groupedGlobal = groupByCategory(globalArticles);
      const globalHtml = renderNewsletterHtml({
        articles: globalArticles,
        grouped: groupedGlobal,
        siteUrl,
        isPersonalized: false,
      });

      await newsletterRef.set({
        id: todayDate,
        date: todayDate,
        content_json: groupedGlobal,
        html_content: globalHtml,
        is_sent: false,
        created_at: new Date().toISOString(),
      });
    }

    // 2. Send personalized morning digests to opted-in users in bounded concurrent batches
    const optedInSnap = await db
      .collection('users')
      .where('daily_email_enabled', '==', true)
      .get();

    const optedInUsers = optedInSnap.docs
      .map((doc) => doc.data() as UserProfile)
      .filter((u) => Boolean(u.email));

    const introCache = new Map<string, string | null>();
    const results: Array<{ uid: string; email: string; status: string; error?: string }> = [];

    for (let i = 0; i < optedInUsers.length; i += EMAIL_BATCH_CONCURRENCY) {
      const chunk = optedInUsers.slice(i, i + EMAIL_BATCH_CONCURRENCY);
      const chunkResults = await Promise.all(
        chunk.map(async (user) => {
          const briefRef = db
            .collection('users')
            .doc(user.uid)
            .collection('daily_briefs')
            .doc(todayDate);
          const receiptRef = deliveryDays(db, user.email).doc(todayDate);
          const [briefSnap, receipt] = await Promise.all([briefRef.get(), receiptRef.get()]);

          if (briefSnap.get('email_sent') === true || receipt.get('email_sent') === true) {
            return { uid: user.uid, email: user.email, status: 'already_sent' };
          }

          // Read recipient history before ranking/AI/email. A read error fails closed.
          const history = await loadDeliveryHistory(db, user.email, todayDate, user.uid);
          const ranked = selectUnseen(rankArticlesForUser(recentWorthy, user), history, 10);
          if (!ranked.length) return { uid: user.uid, email: user.email, status: 'no_new_articles' };
          const userTopics = [
            ...user.interests
              .map((id) => INTEREST_BY_ID.get(id)?.shortLabel)
              .filter((label): label is string => Boolean(label)),
            ...(user.custom_keywords ?? []),
          ];

          const cacheKey = getInterestCacheKey(user) + '|' + ranked.map(a => a.id).join(',');
          let introText: string | null;
          if (introCache.has(cacheKey)) {
            introText = introCache.get(cacheKey) ?? null;
          } else {
            introText = await generatePersonalizedIntro(
              { display_name: null, interests: user.interests, custom_keywords: user.custom_keywords },
              ranked
            );
            introCache.set(cacheKey, introText);
          }

          const groupedUser = groupByCategory(ranked);
          const html = renderNewsletterHtml({
            articles: ranked,
            grouped: groupedUser,
            introText,
            userTopics,
            siteUrl,
            isPersonalized: true,
          });

          const { data: emailData, error: emailError } = await resend.emails.send({
            from: fromEmail,
            to: user.email,
            subject: `AI Morning Brief (${new Date().toLocaleDateString()})`,
            html,
          }, { idempotencyKey: `morning-brief/${recipientKey(user.email)}/${todayDate}` });

          const accepted = !emailError && Boolean(emailData?.id);
          const sendError = emailError?.message ?? (accepted ? null : 'Missing Resend message ID');
          const batch = db.batch();
          batch.set(briefRef, {
            date: todayDate,
            intro_text: introText,
            article_ids: ranked.map((a) => a.id),
            email_sent: accepted,
            email_error: sendError,
            updated_at: new Date().toISOString(),
          });

          // A rejected send does not enter history. Record exact successful payload
          // with the per-user log in one atomic Firestore batch.
          if (accepted) batch.set(receiptRef, {
            date: todayDate,
            email_sent: true,
            ...snapshotArticles(ranked),
            updated_at: new Date().toISOString(),
          });
          await batch.commit();

          return {
            uid: user.uid,
            email: user.email,
            status: accepted ? 'sent' : 'failed',
            ...(sendError ? { error: sendError } : {}),
          };
        })
      );
      results.push(...chunkResults);
    }

    // 3. Fallback: if no users have opted in yet, preserve single-recipient env behavior
    if (optedInUsers.length === 0 && process.env.NEWSLETTER_TO_EMAIL) {
      const email = process.env.NEWSLETTER_TO_EMAIL;
      const receiptRef = deliveryDays(db, email).doc(todayDate);
      const receipt = await receiptRef.get();
      if (receipt.get('email_sent') === true) {
        return NextResponse.json({ message: 'Newsletter already generated and sent for today' });
      }
      // A pre-upgrade send today may not have a recipient receipt. Avoid an
      // ambiguous same-day resend; do not use global flags as historical receipts.
      if (existingGlobal.get('is_sent') === true) {
        return NextResponse.json({ message: 'Possible legacy send today; skipped to avoid duplicate.' });
      }
      // The global archive is not an email receipt. Render the actual selected items.
      const history = await loadDeliveryHistory(db, email, todayDate);
      const selected = selectUnseen(recentWorthy, history, 12);
      if (!selected.length) {
        return NextResponse.json({ success: true, message: 'No new worthy articles for fallback recipient.' });
      }
      const globalHtml = renderNewsletterHtml({
        articles: selected,
        grouped: groupByCategory(selected),
        siteUrl,
      });

      const { data: emailData, error: emailError } = await resend.emails.send({
        from: fromEmail,
        to: email,
        subject: `AI Morning Brief - ${new Date().toLocaleDateString()}`,
        html: globalHtml,
      }, { idempotencyKey: `morning-brief/${recipientKey(email)}/${todayDate}` });

      if (emailError || !emailData?.id) {
        // A confirmed unsuccessful fallback attempt is only a migration marker;
        // never overwrite a concurrent successful receipt or mark this as sent.
        if (emailError) await db.runTransaction(async tx => {
          const current = await tx.get(receiptRef);
          if (!current.exists) tx.set(receiptRef, { date: todayDate, email_sent: false });
        });
        return NextResponse.json({
          success: false,
          warning: 'Newsletter archived but fallback email failed',
          error: emailError?.message ?? 'Missing Resend message ID',
        }, { status: 502 });
      }

      const batch = db.batch();
      batch.set(receiptRef, {
        date: todayDate,
        email_sent: true,
        ...snapshotArticles(selected),
        updated_at: new Date().toISOString(),
      });
      batch.update(newsletterRef, { is_sent: true });
      await batch.commit();
      return NextResponse.json({ success: true, message: 'Fallback newsletter generated and sent' });
    }

    const anySent = results.some((r) => r.status === 'sent' || r.status === 'already_sent');
    if (anySent) {
      await newsletterRef.update({ is_sent: true });
    }

    return NextResponse.json({
      success: true,
      subscribers: optedInUsers.length,
      results,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Newsletter pipeline failed:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return runNewsletter(request);
}

export async function GET(request: Request) {
  return runNewsletter(request);
}
