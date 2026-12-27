import ClientHome from './ClientHome';
import { CURATED_FALLBACK_ARTICLES } from '@/lib/constants';
import {
  applyUserArticleStatuses,
  getCachedActiveSourcesCount,
  getCachedWorthyRecentArticles,
  type ArticleView,
  type UserProfile,
} from '@/lib/brief-store';
import { getOrCreateUserProfile, getSessionUser } from '@/lib/auth-server';
import { rankArticlesForUser } from '@/lib/interests';

// Opt out of caching so server renders fresh feed when invalidated or stale
export const dynamic = 'force-dynamic';

export default async function Home() {
  let todayFeed: ArticleView[] = [];
  let totalSources = 12;
  let userProfile: UserProfile | null = null;

  try {
    const [sessionUser, recentArticles, sourcesCount] = await Promise.all([
      getSessionUser(),
      getCachedWorthyRecentArticles(7),
      getCachedActiveSourcesCount(),
    ]);

    totalSources = sourcesCount || 12;
    todayFeed = recentArticles;

    if (sessionUser) {
      userProfile = await getOrCreateUserProfile(sessionUser);
      if (todayFeed.length > 0) {
        const withStatuses = await applyUserArticleStatuses(sessionUser.uid, todayFeed);
        todayFeed = rankArticlesForUser(withStatuses, userProfile);
      }
    }
  } catch (err) {
    console.warn('Firestore temporarily unreachable, loading curated briefing:', err);
  }

  // Graceful fallback to rich curated AI stories if database is empty or unreachable
  if (todayFeed.length === 0) {
    const fallback = CURATED_FALLBACK_ARTICLES as unknown as ArticleView[];
    todayFeed = userProfile ? rankArticlesForUser(fallback, userProfile) : fallback;
  }

  return (
    <ClientHome
      articles={todayFeed}
      totalSources={totalSources}
      initialUser={userProfile}
    />
  );
}
