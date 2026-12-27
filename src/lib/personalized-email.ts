import { ai } from './gemini';
import type { ArticleView, UserProfile } from './brief-store';
import { INTEREST_BY_ID, type PersonalizedArticle } from './interests';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function generatePersonalizedIntro(
  user: Pick<UserProfile, 'display_name' | 'interests' | 'custom_keywords'>,
  topArticles: PersonalizedArticle[]
): Promise<string | null> {
  if (topArticles.length === 0) return null;

  const interestLabels = user.interests
    .map((id) => INTEREST_BY_ID.get(id)?.label)
    .filter((label): label is string => Boolean(label));
  const topics = [...interestLabels, ...(user.custom_keywords ?? [])];
  if (topics.length === 0) return null;

  const headlines = topArticles
    .slice(0, 5)
    .map((a) => {
      const an = Array.isArray(a.analysis) ? a.analysis[0] : a.analysis;
      return `- ${an?.short_headline || a.title}`;
    })
    .join('\n');

  const prompt = `Write a concise, crisp 2-sentence morning briefing intro for ${
    user.display_name || 'the reader'
  } focused on their AI & Tech interests (${topics.join(', ')}).
Top stories today:
${headlines}
Keep it factual, insightful, and under 55 words. Plain text only (no markdown bullets).`;

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        temperature: 0.3,
        abortSignal: AbortSignal.timeout(8000),
      },
    });
    return res.text?.trim() || null;
  } catch {
    return null;
  }
}

export function renderNewsletterHtml({
  articles,
  grouped,
  introText,
  userTopics,
  siteUrl,
  isPersonalized,
}: {
  articles: Array<ArticleView | PersonalizedArticle>;
  grouped: Record<string, ArticleView[]>;
  introText?: string | null;
  userTopics?: string[];
  siteUrl: string;
  isPersonalized?: boolean;
}): string {
  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const htmlParts = [
    `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1a1a1a;">`,
    `<h1 style="font-size: 28px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 8px;">AI MORNING BRIEF</h1>`,
    `<p style="color: #666; font-size: 14px; margin-bottom: 20px; border-bottom: 1px solid #eaeaea; padding-bottom: 16px;">${escapeHtml(dateLabel)}${isPersonalized ? ' · Personalized Edition' : ''}</p>`,
  ];

  if (introText) {
    htmlParts.push(`
      <div style="background: #f4f7f5; border-left: 3px solid #2e6f56; padding: 14px 16px; border-radius: 6px; margin-bottom: 24px;">
        <p style="font-size: 14px; line-height: 1.6; color: #222; margin: 0;">${escapeHtml(introText)}</p>
      </div>
    `);
  }

  if (userTopics && userTopics.length > 0) {
    htmlParts.push(
      `<p style="font-size: 12px; color: #555; margin-bottom: 24px;"><strong>Your topics:</strong> ${escapeHtml(userTopics.join(' · '))}</p>`
    );
  }

  for (const [category, categoryArticles] of Object.entries(grouped)) {
    htmlParts.push(
      `<h2 style="font-size: 20px; color: #000; margin-top: 28px; margin-bottom: 16px; border-bottom: 2px solid #000; display: inline-block; padding-bottom: 4px;">${escapeHtml(category)}</h2>`
    );

    for (const article of categoryArticles) {
      const analysis = Array.isArray(article.analysis) ? article.analysis[0] : article.analysis;
      const matched: string[] =
        'matched_interests' in article && Array.isArray(article.matched_interests)
          ? (article.matched_interests as string[])
          : [];
      htmlParts.push(`
        <div style="margin-bottom: 28px;">
          <h3 style="font-size: 18px; font-weight: 700; margin-bottom: 4px; line-height: 1.3;">${escapeHtml(analysis?.short_headline || article.title)}</h3>
          <p style="font-size: 12px; color: #666; margin-bottom: 10px; font-weight: 500;">
            ${escapeHtml(article.source?.name || 'Unknown Source')} • ${escapeHtml(new Date(article.publication_date).toLocaleDateString())}${
              matched.length > 0 ? ` • Matched: ${escapeHtml(matched.join(', '))}` : ''
            }
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #333; margin-bottom: 12px;">
            ${escapeHtml(analysis?.detailed_summary || article.description || '')}
          </p>
          <div style="background: #f9f9f9; padding: 12px; border-radius: 6px; margin-bottom: 12px;">
            <p style="font-size: 14px; line-height: 1.5; margin: 0;"><strong>Why it matters:</strong> ${escapeHtml(analysis?.why_it_matters || '')}</p>
          </div>
          <a href="${escapeHtml(article.url)}" style="display: inline-block; color: #0066cc; text-decoration: none; font-size: 14px; font-weight: 600;">Read Original →</a>
        </div>
      `);
    }
  }

  // Note: `articles` param can be used for future summary counts without duplicating logic
  void articles;

  htmlParts.push(`
    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #eaeaea; text-align: center;">
      <a href="${escapeHtml(siteUrl)}" style="display: inline-block; background: #000; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 600; font-size: 14px;">Open Full Brief in App</a>
      <p style="font-size: 12px; color: #888; margin-top: 14px;">
        Want to adjust your topics or pause morning reminders? <a href="${escapeHtml(siteUrl)}/preferences" style="color: #555;">Manage preferences</a>.
      </p>
    </div>
  `);

  htmlParts.push(`</div>`);
  return htmlParts.join('\n');
}
