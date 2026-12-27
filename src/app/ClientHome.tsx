'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Feed from './Feed';
import Interactive3DCard from '@/components/ui/interactive-3d-card';
import { GlowCard } from '@/components/ui/spotlight-card';
import CinematicOrbitHero from '@/components/ui/cinematic-orbit-hero';
import GlassFolder, { FolderFile } from '@/components/ui/glass-folder';
import Link from 'next/link';
import {
  Sparkles,
  Activity,
  FileText,
  Clock,
  TrendingUp,
  Trash2,
  ArrowRight,
  Bookmark,
  Compass,
  Bell,
  SlidersHorizontal,
  LogIn,
} from 'lucide-react';
import CartoonMascot from '@/components/CartoonMascot';
import { cleanupDatabase, wipeSavedArticles } from './actions';
import type { ArticleStatusData, ArticleView, UserProfile } from '@/lib/brief-store';
import { INTEREST_BY_ID } from '@/lib/interests';
import { sanitizeHttpUrl } from '@/lib/sanitize';
import { useAuth } from '@/components/AuthProvider';

type ClientArticle = ArticleView & { matched_interests?: string[] };

const ART_PRESETS: ("champagne" | "dusk" | "aurora" | "glacier" | "ember")[] = [
  "champagne", "dusk", "aurora", "glacier", "ember"
];

export default function ClientHome({
  articles,
  totalSources = 12,
  initialUser = null,
}: {
  articles: ClientArticle[];
  totalSources?: number;
  initialUser?: UserProfile | null;
}) {
  const router = useRouter();
  const { user: contextUser, openAuthModal } = useAuth();
  const activeUser = contextUser ?? initialUser;

  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, { is_read?: boolean; is_saved?: boolean }>
  >({});
  const [wipedSaved, setWipedSaved] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isWiping, setIsWiping] = useState(false);

  const localArticles = useMemo<ClientArticle[]>(
    () =>
      articles.map(a => {
        const override = statusOverrides[a.id];
        if (!override && !wipedSaved) return a;
        const current = (Array.isArray(a.status) ? a.status[0] : a.status) ?? {
          status: 'unread' as const,
          is_read: false,
          is_saved: false,
          updated_at: '',
        };
        const isRead = override?.is_read ?? current.is_read ?? false;
        const isSaved = override?.is_saved ?? (wipedSaved ? false : current.is_saved ?? false);
        const nextStatus: ArticleStatusData['status'] = isSaved
          ? 'read_later'
          : isRead
            ? 'read'
            : 'unread';
        return {
          ...a,
          status: [
            {
              ...current,
              status: nextStatus,
              is_read: isRead,
              is_saved: isSaved,
            },
          ],
        };
      }),
    [articles, statusOverrides, wipedSaved]
  );

  useEffect(() => {
    // Run background DB cleanup at most once per hour per browser session instead of every tab switch
    try {
      const last = Number(sessionStorage.getItem('brief_cleanup_at') || 0);
      if (Date.now() - last < 60 * 60 * 1000) return;
      sessionStorage.setItem('brief_cleanup_at', String(Date.now()));
    } catch {
      // Ignore sessionStorage restrictions
    }
    cleanupDatabase().catch(() => {});
  }, []);

  const isArticleRead = (article: ClientArticle) => {
    const st = Array.isArray(article.status) ? article.status[0] : article.status;
    return st?.is_read === true || st?.status === 'read';
  };

  const isArticleSaved = (article: ClientArticle) => {
    const st = Array.isArray(article.status) ? article.status[0] : article.status;
    return st?.is_saved === true || st?.status === 'read_later';
  };

  const isArticleCompleted = (article: ClientArticle) => {
    return isArticleRead(article) || isArticleSaved(article);
  };

  const unreadArticles = localArticles.filter(a => !isArticleCompleted(a));
  const hasUnread = unreadArticles.length > 0;
  const feedArticles = hasUnread ? unreadArticles : localArticles;

  const handleArticleStatusChange = useCallback(
    (articleId: string, updates: { is_read?: boolean; is_saved?: boolean }) => {
      setStatusOverrides(prev => ({
        ...prev,
        [articleId]: { ...prev[articleId], ...updates },
      }));
    },
    []
  );

  const handleWipeSaved = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsWiping(true);
    const { success } = await wipeSavedArticles();
    if (success) {
      setWipedSaved(true);
      setStatusOverrides(prev => {
        const next: Record<string, { is_read?: boolean; is_saved?: boolean }> = {};
        for (const [id, val] of Object.entries(prev)) {
          next[id] = { ...val, is_saved: false };
        }
        return next;
      });
    }
    setIsWiping(false);
  };

  const featured = localArticles[0];
  const savedArticles = useMemo(() => localArticles.filter(isArticleSaved), [localArticles]);

  const folderFiles: FolderFile[] = useMemo(
    () =>
      savedArticles.length > 0
        ? savedArticles.map((article, i) => {
            const analysis = Array.isArray(article.analysis) ? article.analysis[0] : article.analysis;
            return {
              name: analysis?.short_headline || article.title,
              meta: `${article.category || 'AI'} · ${article.source?.name || 'News'}`,
              art: ART_PRESETS[i % ART_PRESETS.length],
              href: sanitizeHttpUrl(article.url),
            };
          })
        : [
            { name: "Swipe left on stories", meta: "to save them here", art: "champagne" },
            { name: "Weekend Rabbit Hole", meta: "Saved articles collection", art: "dusk" },
            { name: "Autonomous Systems", meta: "AI Architecture · 5 min", art: "glacier" },
          ],
    [savedArticles]
  );

  const folderMenu = useMemo(
    () => [{ label: "Open Weekend Archive", onSelect: () => router.push('/read-later') }],
    [router]
  );

  const totalRead = localArticles.filter(isArticleRead).length;

  const userInterestLabels = useMemo(() => {
    if (!activeUser) return [];
    const labels = activeUser.interests
      .map((id) => INTEREST_BY_ID.get(id)?.shortLabel)
      .filter((label): label is string => Boolean(label));
    return [...labels, ...(activeUser.custom_keywords ?? [])];
  }, [activeUser]);

  const featuredTags = useMemo(() => {
    if (!featured) return [];
    const matched = Array.isArray(featured.matched_interests) ? featured.matched_interests : [];
    if (matched.length > 0) return matched;
    return [featured.category || 'AI', 'Front Page', 'Curated'];
  }, [featured]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!isReading ? (
        <motion.div
          key="dashboard"
          className="min-h-screen bg-background text-foreground"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {/* CINEMATIC 3D ORBIT HERO */}
          <CinematicOrbitHero
            articles={localArticles}
            onStartReading={() => setIsReading(true)}
          />

          {/* MAIN EDITORIAL CONTENT SECTION */}
          <div className="max-w-6xl mx-auto px-6 md:px-12 py-16 pb-32">

            {/* PERSONALIZATION STATUS BAR */}
            <div className="mb-14 p-5 md:p-6 rounded-3xl bg-card border border-border-subtle flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
              {activeUser ? (
                <>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-sage font-bold">
                      <Sparkles size={13} />
                      <span>Personalized for {activeUser.display_name || activeUser.email}</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-active border border-border-subtle text-[10px] text-foreground">
                        <Bell size={11} className={activeUser.daily_email_enabled ? 'text-sage' : 'text-text-muted'} />
                        Daily 6 AM Email: {activeUser.daily_email_enabled ? 'On' : 'Off'}
                      </span>
                    </div>
                    {userInterestLabels.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {userInterestLabels.map((label) => (
                          <span
                            key={label}
                            className="px-2.5 py-1 rounded-full bg-sage/10 border border-sage/25 text-xs font-medium text-foreground"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-text-secondary">
                        Pick your AI &amp; Tech interests so your morning feed and email digest rank around what you care about.
                      </p>
                    )}
                  </div>

                  <Link
                    href="/preferences"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-surface-active border border-border-subtle hover:border-sage/50 text-xs font-bold uppercase tracking-wider text-foreground shrink-0 transition-colors"
                  >
                    <SlidersHorizontal size={14} className="text-sage" />
                    <span>{activeUser.onboarding_completed ? 'Edit Interests & Email' : 'Complete Setup'}</span>
                  </Link>
                </>
              ) : (
                <>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sage font-bold mb-1">
                      <Bell size={13} /> Personalized AI &amp; Tech Brief
                    </div>
                    <p className="text-sm text-text-secondary">
                      Sign in with Google or Email to pick your AI &amp; Tech interests and opt into daily 6 AM update emails.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-foreground text-background text-xs font-bold uppercase tracking-wider hover:opacity-90 shrink-0 transition-opacity cursor-pointer"
                  >
                    <LogIn size={14} />
                    <span>Sign In &amp; Personalize</span>
                  </button>
                </>
              )}
            </div>

            {/* FEATURED STORY SPOTLIGHT */}
            {featured && (
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="mb-24"
              >
                <div className="flex items-center gap-4 mb-8">
                  <div className="h-[1px] flex-1 bg-border-subtle"></div>
                  <span className="text-xs font-mono font-bold tracking-widest uppercase text-sage flex items-center gap-2">
                    <Sparkles size={14} /> {activeUser && userInterestLabels.length > 0 ? 'Top Story For Your Interests' : 'Lead Story of the Day'}
                  </span>
                  <div className="h-[1px] flex-1 bg-border-subtle"></div>
                </div>

                <div
                  onClick={() => setIsReading(true)}
                  className="cursor-pointer group"
                >
                  <Interactive3DCard
                    image={featured.image_url}
                    title={featured.analysis?.[0]?.short_headline || featured.title}
                    description={(featured.analysis?.[0]?.one_sentence_summary || featured.description || '').replace(/<[^>]+>/g, '')}
                    tags={featuredTags}
                    actions={
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-sage group-hover:translate-x-1 transition-transform">
                        Read Story in Full Brief <ArrowRight size={16} />
                      </span>
                    }
                    className="max-w-5xl mx-auto"
                  />
                </div>
              </motion.div>
            )}

            {/* TWO-COLUMN EDITORIAL: GLASS FOLDER SAVED SECTION & METHODOLOGY */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-24 items-center">

              {/* GLASS FOLDER INTERACTIVE CONTAINER */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="flex flex-col items-center lg:items-start"
              >
                <div className="w-full mb-6 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-mono tracking-widest uppercase text-sage font-bold flex items-center gap-2">
                      <Bookmark size={14} /> Personal Vault
                    </span>
                    <Link href="/read-later" className="group flex items-center gap-2 mt-1">
                      <h3 className="text-3xl font-extrabold text-foreground tracking-tight group-hover:text-sage transition-colors">
                        Saved for Later
                      </h3>
                      <ArrowRight size={22} className="text-sage opacity-60 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                    </Link>
                  </div>

                  {savedArticles.length > 0 && (
                    <button
                      onClick={handleWipeSaved}
                      disabled={isWiping}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-card hover:bg-surface-active text-text-muted hover:text-red-400 border border-border-subtle rounded-full text-xs font-bold tracking-wider uppercase transition-all cursor-pointer"
                      title="Clear saved articles"
                    >
                      <Trash2 size={13} />
                      {isWiping ? 'Clearing...' : 'Clear'}
                    </button>
                  )}
                </div>

                <p className="text-text-secondary text-sm font-medium mb-8 max-w-md">
                  Click or tap the glass folder below to fan open your bookmarked intelligence briefings.
                </p>

                {/* THE GLASS FOLDER COMPONENT */}
                <div className="relative p-4 rounded-3xl bg-card border border-border-subtle shadow-xl flex items-center justify-center min-h-[340px] w-full">
                  <GlassFolder
                    label="Saved Stories"
                    art="champagne"
                    width={330}
                    files={folderFiles}
                    action="more"
                    menu={folderMenu}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between w-full px-2">
                  <span className="text-xs font-mono text-text-muted">
                    {savedArticles.length} {savedArticles.length === 1 ? 'item' : 'items'} saved
                  </span>
                  <Link
                    href="/read-later"
                    className="text-xs font-mono font-bold text-sage hover:underline flex items-center gap-1"
                  >
                    View All Saved <ArrowRight size={12} />
                  </Link>
                </div>
              </motion.div>

              {/* METHODOLOGY & HOW IT WORKS */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              >
                <GlowCard glowColor="sage" size="full">
                  <div className="flex flex-col h-full justify-center p-2">
                    <div className="flex items-center justify-between mb-6">
                      <div className="w-12 h-12 rounded-2xl bg-sage/10 border border-sage/25 flex items-center justify-center text-sage">
                        <Compass className="size-6" />
                      </div>
                      <CartoonMascot state="thinking" size={44} />
                    </div>

                    <h3 className="text-3xl font-extrabold text-foreground mb-4 tracking-tight">
                      Curated Daily Intelligence
                    </h3>

                    <p className="text-text-secondary text-sm mb-6 leading-relaxed">
                      Instead of overwhelming noise, our agentic pipeline filters research preprints, lab announcements, and developer blogs down to your AI &amp; Tech interests.
                    </p>

                    <div className="space-y-4 text-sm text-text-secondary">
                      <div className="flex gap-4 items-start">
                        <span className="font-mono text-sage font-bold text-xs px-2 py-0.5 rounded bg-sage/10">01</span>
                        <p><strong className="text-foreground">Continuous Ingestion:</strong> Tracking {totalSources} leading AI labs, research institutions, and engineering blogs.</p>
                      </div>
                      <div className="flex gap-4 items-start">
                        <span className="font-mono text-sage font-bold text-xs px-2 py-0.5 rounded bg-sage/10">02</span>
                        <p><strong className="text-foreground">Personalized Ranking:</strong> Tailored around your chosen AI &amp; Tech topics and what you read or bookmark.</p>
                      </div>
                      <div className="flex gap-4 items-start">
                        <span className="font-mono text-sage font-bold text-xs px-2 py-0.5 rounded bg-sage/10">03</span>
                        <p><strong className="text-foreground">Morning Dispatch:</strong> Swipe right to archive, swipe left to bookmark, or opt in to a daily 6 AM email.</p>
                      </div>
                    </div>

                    <div className="mt-8 pt-6 border-t border-border-subtle flex items-center justify-between">
                      <button
                        onClick={() => setIsReading(true)}
                        className="inline-flex items-center gap-2 text-sm font-bold text-sage hover:text-foreground transition-colors cursor-pointer"
                      >
                        Launch Interactive Feed <ArrowRight size={15} />
                      </button>
                      <span className="font-mono text-[10px] text-sage uppercase tracking-widest bg-sage/10 px-3 py-1 rounded-full border border-sage/25">
                        Live Briefing
                      </span>
                    </div>
                  </div>
                </GlowCard>
              </motion.div>

            </div>

            {/* EDITORIAL ANALYTICS GRID */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="w-full"
            >
              <div className="flex items-center gap-4 mb-8">
                <div className="h-[1px] flex-1 bg-border-subtle"></div>
                <h2 className="text-xs font-mono tracking-widest uppercase text-text-muted font-bold">
                  Intelligence Metrics
                </h2>
                <div className="h-[1px] flex-1 bg-border-subtle"></div>
              </div>

              <div className="bg-card border border-border-subtle rounded-[2rem] p-8 md:p-12 w-full shadow-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-center">

                  <div className="p-6 rounded-2xl bg-background/80 border border-border-subtle shadow-sm">
                    <div className="flex justify-center mb-4 text-sage"><FileText size={28} /></div>
                    <div className="text-3xl font-extrabold text-foreground mb-1">{localArticles.length}</div>
                    <div className="text-xs text-text-muted font-mono uppercase tracking-wider">Briefings Available</div>
                  </div>

                  <div className="p-6 rounded-2xl bg-background/80 border border-border-subtle shadow-sm">
                    <div className="flex justify-center mb-4 text-sage"><Activity size={28} /></div>
                    <div className="text-3xl font-extrabold text-foreground mb-1">{totalSources}</div>
                    <div className="text-xs text-text-muted font-mono uppercase tracking-wider">Sources Monitored</div>
                  </div>

                  <div className="p-6 rounded-2xl bg-background/80 border border-border-subtle shadow-sm">
                    <div className="flex justify-center mb-4 text-sage"><Clock size={28} /></div>
                    <div className="text-3xl font-extrabold text-foreground mb-1">{totalRead}</div>
                    <div className="text-xs text-text-muted font-mono uppercase tracking-wider">Completed Stories</div>
                  </div>

                  <div className="p-6 rounded-2xl bg-background/80 border border-border-subtle shadow-sm">
                    <div className="flex justify-center mb-4 text-sage"><TrendingUp size={28} /></div>
                    <div className="text-3xl font-extrabold text-foreground mb-1">98%</div>
                    <div className="text-xs text-text-muted font-mono uppercase tracking-wider">Signal to Noise</div>
                  </div>

                </div>
              </div>
            </motion.div>

          </div>
        </motion.div>
      ) : (
        <motion.div
          key="reader"
          className="fixed inset-0 bg-background flex items-center justify-center overflow-hidden z-50"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, scale: 1.02, transition: { duration: 0.18 } }}
        >
          <Feed
            initialArticles={feedArticles}
            onClose={() => setIsReading(false)}
            onArticleStatusChange={handleArticleStatusChange}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
