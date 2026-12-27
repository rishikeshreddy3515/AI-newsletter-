'use client';

import React, { useState } from 'react';
import { Bell, Check, Loader2, Plus, Sparkles, Tag, X } from 'lucide-react';
import type { UserProfile } from '@/lib/brief-store';
import { AI_TECH_INTERESTS, INTEREST_BY_ID } from '@/lib/interests';

interface PreferencesEditorProps {
  initialUser: UserProfile;
  submitLabel?: string;
  onSaved?: (updated: UserProfile) => void;
}

export default function PreferencesEditor({
  initialUser,
  submitLabel = 'Save Preferences',
  onSaved,
}: PreferencesEditorProps) {
  const [dailyEmailEnabled, setDailyEmailEnabled] = useState(initialUser.daily_email_enabled);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(initialUser.interests);
  const [customKeywords, setCustomKeywords] = useState<string[]>(initialUser.custom_keywords ?? []);
  const [keywordInput, setKeywordInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const toggleInterest = (id: string) => {
    setSavedNotice(false);
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const addKeyword = () => {
    const clean = keywordInput.trim().slice(0, 40);
    if (clean.length < 2) return;
    if (!customKeywords.some((k) => k.toLowerCase() === clean.toLowerCase()) && customKeywords.length < 15) {
      setCustomKeywords((prev) => [...prev, clean]);
    }
    setKeywordInput('');
    setSavedNotice(false);
  };

  const removeKeyword = (kw: string) => {
    setCustomKeywords((prev) => prev.filter((k) => k !== kw));
    setSavedNotice(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch('/api/user/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          daily_email_enabled: dailyEmailEnabled,
          interests: selectedInterests,
          custom_keywords: customKeywords,
          onboarding_completed: true,
        }),
      });
      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Could not save preferences.');
      }
      setSavedNotice(true);
      onSaved?.(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const learnedEntries = Object.entries(initialUser.inferred_interests ?? {})
    .filter(([, score]) => score > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 4);

  return (
    <form onSubmit={handleSave} className="space-y-7">
      {/* Daily Morning Email Reminder Opt-In */}
      <div className="p-5 rounded-2xl bg-background/70 border border-border-subtle">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sage/15 text-sage border border-sage/25 flex items-center justify-center shrink-0">
              <Bell size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Daily Morning Update Email
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Receive a personalized morning digest at <span className="font-mono text-foreground">{initialUser.email}</span> around 06:00 AM IST tailored to your selected topics.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={dailyEmailEnabled}
            onClick={() => {
              setDailyEmailEnabled((prev) => !prev);
              setSavedNotice(false);
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              dailyEmailEnabled ? 'bg-sage' : 'bg-border-subtle'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-background shadow transition-transform ${
                dailyEmailEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* AI & Tech Interest Picker */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Your AI &amp; Tech Interests
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Choose the areas you want prioritized in your daily feed and morning email.
            </p>
          </div>
          <span className="text-xs font-mono text-sage font-bold">
            {selectedInterests.length} selected
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {AI_TECH_INTERESTS.map((option) => {
            const active = selectedInterests.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => toggleInterest(option.id)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-sage/12 border-sage/60 shadow-[0_0_24px_-10px_rgba(var(--glow-rgb),0.35)]'
                    : 'bg-background/60 border-border-subtle hover:border-sage/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-bold text-foreground">{option.label}</span>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border text-background ${
                      active
                        ? 'bg-sage border-sage'
                        : 'border-border-subtle bg-transparent text-transparent'
                    }`}
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">{option.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom AI/Tech Keywords */}
      <div>
        <label className="block text-sm font-bold text-foreground mb-1">
          Custom AI &amp; Tech Keywords <span className="text-xs font-normal text-text-muted">(optional)</span>
        </label>
        <p className="text-xs text-text-secondary mb-3">
          Track specific tools, labs, or themes like <span className="font-mono">RAG</span>, <span className="font-mono">Rust</span>, or <span className="font-mono">CUDA</span>.
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addKeyword();
              }
            }}
            placeholder="Add a keyword and press Enter..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-border-subtle bg-background text-foreground text-sm focus:outline-none focus:border-sage"
          />
          <button
            type="button"
            onClick={addKeyword}
            className="px-4 py-2 rounded-xl bg-surface-active border border-border-subtle text-foreground text-xs font-bold uppercase tracking-wider hover:border-sage/50 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} /> Add
          </button>
        </div>

        {customKeywords.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {customKeywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/15 border border-gold/30 text-xs font-mono font-semibold text-foreground"
              >
                <Tag size={11} className="text-gold" />
                {kw}
                <button
                  type="button"
                  onClick={() => removeKeyword(kw)}
                  aria-label={`Remove ${kw}`}
                  className="text-text-muted hover:text-red-400 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Automatically inferred reading interests */}
      {learnedEntries.length > 0 && (
        <div className="p-4 rounded-2xl bg-sage/5 border border-sage/20">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-sage mb-2">
            <Sparkles size={12} /> Learned from your reading &amp; saves
          </div>
          <div className="flex flex-wrap gap-2">
            {learnedEntries.map(([id, score]) => {
              const label = INTEREST_BY_ID.get(id)?.shortLabel ?? id;
              return (
                <span
                  key={id}
                  className="px-2.5 py-1 rounded-full bg-card border border-border-subtle text-xs text-text-secondary font-medium"
                >
                  {label} <span className="font-mono text-sage">+{score}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="p-3 rounded-xl bg-sage/10 border border-sage/25 text-xs text-sage font-medium">
          Preferences saved — your daily brief and morning digest settings are updated.
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-2xl bg-foreground text-background font-bold text-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
