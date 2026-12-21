'use client';

import { useState, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SwipeCard, { SwipeCardHandle } from '@/components/SwipeCard';
import { updateArticleStatus, revalidateReadingRoutes } from './actions';
import { ArrowLeft, RefreshCw, Book, Bookmark } from 'lucide-react';
import CartoonMascot from '@/components/CartoonMascot';

export default function Feed({
  initialArticles,
  onClose,
  onArticleStatusChange,
}: {
  initialArticles: any[];
  onClose: () => void;
  onArticleStatusChange?: (articleId: string, updates: { is_read?: boolean; is_saved?: boolean }) => void;
}) {
  const [articles, setArticles] = useState(initialArticles);
  const [isSwiping, setIsSwiping] = useState(false);
  const activeCardRef = useRef<SwipeCardHandle>(null);
  const mutatedRef = useRef(false);

  const handleClose = () => {
    if (mutatedRef.current) {
      revalidateReadingRoutes().catch(() => {});
    }
    onClose();
  };

  const handleSwipe = (articleId: string, direction: 'left' | 'right') => {
    mutatedRef.current = true;

    // 1. Instantly advance the UI state
    setArticles(prev => prev.filter(a => a.id !== articleId));

    // 2. Sync parent dashboard state immediately
    const updates = direction === 'right' ? { is_read: true } : { is_saved: true };
    onArticleStatusChange?.(articleId, updates);

    // 3. Perform optimistic database update in the background (non-blocking)
    updateArticleStatus(articleId, updates).catch(err => {
      console.warn('Background sync warning:', err);
    });
  };

  const triggerSwipe = async (dir: 'left' | 'right') => {
    if (isSwiping || articles.length === 0) return;
    setIsSwiping(true);

    const currentArticle = articles[0];
    if (activeCardRef.current) {
      try {
        await activeCardRef.current.swipe(dir);
      } catch {
        handleSwipe(currentArticle.id, dir);
      }
    } else {
      handleSwipe(currentArticle.id, dir);
    }

    setTimeout(() => {
      setIsSwiping(false);
    }, 160);
  };

  if (articles.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-text-secondary relative w-full h-[100dvh] bg-background overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <div
            className="w-[80vw] h-[80vw] max-w-3xl max-h-3xl rounded-full opacity-35"
            style={{ background: 'radial-gradient(circle, rgba(143,162,138,0.35) 0%, rgba(143,162,138,0) 70%)' }}
          />
        </div>

        <button 
          onClick={handleClose}
          className="absolute top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-sage-soft/30 backdrop-blur-xl border border-sage/20 rounded-full font-bold shadow-sm hover:scale-105 transition-transform text-foreground cursor-pointer"
        >
          <ArrowLeft size={16} /> Dashboard
        </button>

        <motion.div 
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="relative z-10 flex flex-col items-center text-center p-12 backdrop-blur-xl bg-white/5 dark:bg-black/20 border border-sage/20 rounded-[3rem] shadow-2xl max-w-xl mx-4"
        >
          <div className="mb-6 flex items-center justify-center">
            <CartoonMascot state="reading" size={88} />
          </div>
          
          <h2 className="text-4xl md:text-5xl font-extrabold mb-4 text-foreground tracking-tight drop-shadow-sm">You're all caught up.</h2>
          <p className="mb-12 text-lg text-text-secondary font-medium leading-relaxed max-w-md">
            You've successfully cleared today's intelligence brief. Want to reinforce what you've learned?
          </p>
          
          <button 
            onClick={() => setArticles(initialArticles)}
            className="group relative flex h-16 w-full max-w-[280px] items-center justify-center overflow-hidden rounded-full border border-sage/30 bg-gradient-to-r from-sage to-sage-soft px-10 shadow-[0_0_40px_-10px_rgba(143,162,138,0.6)] transition-all duration-300 ease-out hover:scale-105 hover:shadow-[0_0_80px_-15px_rgba(143,162,138,0.8)] active:scale-95 cursor-pointer"
          >
            <div className="absolute inset-0 w-full h-full bg-white/20 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 ease-out"></div>
            <span className="relative z-10 flex items-center gap-3 text-lg font-extrabold tracking-widest uppercase text-white drop-shadow-md">
              <RefreshCw size={22} className="group-hover:rotate-180 transition-transform duration-700 ease-in-out" />
              Read Again
            </span>
          </button>
        </motion.div>
      </div>
    );
  }

  const activeArticle = articles[0];
  const st = activeArticle ? (Array.isArray(activeArticle.status) ? activeArticle.status[0] : activeArticle.status) : null;
  const isRead = st?.is_read === true || st?.status === 'read';
  const isSaved = st?.is_saved === true || st?.status === 'read_later';

  const analysis = activeArticle ? (Array.isArray(activeArticle.analysis) ? activeArticle.analysis[0] : activeArticle.analysis) : null;
  const editorialComment = analysis?.editorial_comment;

  return (
    <div className="flex flex-col lg:flex-row items-center justify-center w-full h-[100dvh] max-w-7xl mx-auto px-6 lg:px-12 py-6 pt-20 lg:py-24 relative bg-background gap-4 lg:gap-24 overflow-hidden">
      <button 
        onClick={handleClose}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-sage-soft/30 backdrop-blur-xl border border-sage/20 rounded-full font-bold shadow-sm hover:scale-105 transition-transform text-foreground cursor-pointer"
      >
        <ArrowLeft size={16} /> Dashboard
      </button>

      {/* LEFT COLUMN: Editorial Content (HIDDEN ON MOBILE) */}
      <div className="hidden lg:flex flex-1 w-full max-w-2xl flex-col justify-center h-full relative z-20 order-2 lg:order-1 pt-4 lg:pt-0 overflow-hidden">
        <AnimatePresence mode="wait">
          {activeArticle && (
            <motion.div 
              key={activeArticle.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="flex flex-col h-full overflow-y-auto hide-scrollbar pb-4 lg:pb-32 pr-2"
            >
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-extrabold text-foreground mb-6 leading-[1.1] tracking-tight">
                {analysis?.short_headline || activeArticle.title}
              </h2>
              
              {editorialComment && (
                <div className="flex items-start gap-4 mb-6 bg-sage-soft/10 p-5 rounded-2xl border border-sage/20">
                  <div>
                    <p className="text-xs font-mono font-bold text-sage mb-2 uppercase tracking-wider">AI Insight</p>
                    <p className="text-[15px] text-text-secondary italic leading-relaxed">"{editorialComment}"</p>
                  </div>
                </div>
              )}

              <div className="prose max-w-none">
                <p className="text-[16px] sm:text-[19px] leading-relaxed mb-6 text-foreground font-medium">
                  {analysis?.detailed_summary}
                </p>

                <div className="bg-sage-soft/10 rounded-2xl p-6 mb-8 border border-sage/10">
                  <h3 className="text-xs font-black text-foreground mb-3 uppercase tracking-widest flex items-center gap-2 font-mono">
                    <span className="w-2 h-2 bg-gold rounded-full"></span>
                    Why it matters
                  </h3>
                  <p className="text-text-secondary text-[15px] leading-relaxed m-0">
                    {analysis?.why_it_matters}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Buttons (Desktop ONLY) */}
        <div className="hidden lg:flex items-center gap-6 mt-4 lg:mt-auto pb-4 lg:pb-0 shrink-0">
          <button 
            onClick={() => triggerSwipe('left')}
            disabled={isSwiping}
            className="w-16 h-16 flex items-center justify-center bg-sage-soft/20 backdrop-blur-xl border border-sage/30 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-transform text-gold group shrink-0 disabled:opacity-50 cursor-pointer"
            aria-label="Read Later"
            title="Bookmark / Save for Later (Swipe Left)"
          >
            <Bookmark size={24} strokeWidth={isSaved ? 0 : 2} className={isSaved ? "fill-current scale-110" : "transition-transform group-hover:scale-110"} />
          </button>
          <button 
            onClick={() => triggerSwipe('right')}
            disabled={isSwiping}
            className="w-16 h-16 flex items-center justify-center bg-sage-soft/20 backdrop-blur-xl border border-sage/30 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-transform text-sage group shrink-0 disabled:opacity-50 cursor-pointer"
            aria-label="Mark Read"
            title="Mark as Read / Next (Swipe Right)"
          >
            <Book size={24} strokeWidth={isRead ? 0 : 2} className={isRead ? "fill-current scale-110" : "transition-transform group-hover:scale-110"} />
          </button>
          <span className="text-sm font-bold text-text-muted uppercase tracking-widest ml-4 select-none">
            Swipe or Click
          </span>
        </div>
      </div>

      {/* RIGHT COLUMN: Dribbble Card Stack */}
      <div className="flex-1 min-h-0 h-full w-full lg:h-[65vh] lg:flex-1 max-w-md lg:max-w-lg relative perspective-1000 z-10 order-1 lg:order-2 shrink-0">
        <AnimatePresence>
          {articles.slice(0, 3).map((article, index) => {
            const isActive = index === 0;
            return (
              <SwipeCard
                key={article.id}
                ref={isActive ? activeCardRef : null}
                article={article}
                isActive={isActive}
                index={index}
                onSwipe={(dir) => handleSwipe(article.id, dir)}
              />
            );
          })}
        </AnimatePresence>
      </div>

      {/* Action Buttons (Mobile ONLY) */}
      <div className="flex lg:hidden items-center justify-center gap-8 mt-4 order-3 z-20 w-full shrink-0 pb-6">
        <button 
          onClick={() => triggerSwipe('left')}
          disabled={isSwiping}
          className="w-16 h-16 flex items-center justify-center bg-sage-soft/10 backdrop-blur-xl border border-sage/20 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-transform text-gold group shrink-0 disabled:opacity-50 cursor-pointer"
          aria-label="Read Later"
          title="Bookmark / Save for Later"
        >
          <Bookmark size={28} strokeWidth={isSaved ? 0 : 2} className={isSaved ? "fill-current scale-110" : "transition-transform group-hover:scale-110"} />
        </button>
        <button 
          onClick={() => triggerSwipe('right')}
          disabled={isSwiping}
          className="w-16 h-16 flex items-center justify-center bg-sage-soft/10 backdrop-blur-xl border border-sage/20 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-transform text-sage group shrink-0 disabled:opacity-50 cursor-pointer"
          aria-label="Mark Read"
          title="Mark as Read / Next"
        >
          <Book size={28} strokeWidth={isRead ? 0 : 2} className={isRead ? "fill-current scale-110" : "transition-transform group-hover:scale-110"} />
        </button>
      </div>
    </div>
  );
}
