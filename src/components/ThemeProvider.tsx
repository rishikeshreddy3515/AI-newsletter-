'use client';

import React, { createContext, useContext, useCallback, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'dark' | 'light';

interface ThemeContextValue {
  theme: Theme;
  mounted: boolean;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

const STORAGE_KEY = 'ai-brief-theme';
const listeners = new Set<() => void>();
let switchSeq = 0;
let activeTransition: { skipTransition?: () => void } | null = null;

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      const next: Theme = e.newValue === 'light' ? 'light' : 'dark';
      applyThemeToDom(next);
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getClientSnapshot(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function getServerSnapshot(): Theme {
  return 'dark';
}

function subscribeNoop() {
  return () => {};
}

function applyThemeToDom(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

function persistAndNotify(next: Theme) {
  applyThemeToDom(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage access issues
  }
  listeners.forEach((listener) => listener());
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  const setTheme = useCallback((next: Theme) => {
    const root = document.documentElement;
    const seq = ++switchSeq;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    if (!prefersReducedMotion && typeof docWithVT.startViewTransition === 'function') {
      activeTransition?.skipTransition?.();
      // Suppress element-level CSS color transitions while capturing the new snapshot
      root.dataset.themeSwitching = 'vt';
      try {
        const vt = docWithVT.startViewTransition(() => {
          flushSync(() => {
            persistAndNotify(next);
          });
        }) as {
          ready: Promise<void>;
          finished: Promise<void>;
          skipTransition?: () => void;
        };
        activeTransition = vt;
        Promise.resolve(vt.ready ?? vt.finished)
          .catch(() => {})
          .finally(() => {
            if (switchSeq === seq) {
              delete root.dataset.themeSwitching;
            }
          });
        Promise.resolve(vt.finished)
          .catch(() => {})
          .finally(() => {
            if (activeTransition === vt) {
              activeTransition = null;
            }
          });
        return;
      } catch {
        if (switchSeq === seq) {
          delete root.dataset.themeSwitching;
        }
      }
    }

    if (!prefersReducedMotion) {
      root.dataset.themeSwitching = 'css';
      persistAndNotify(next);
      window.setTimeout(() => {
        if (switchSeq === seq) {
          delete root.dataset.themeSwitching;
        }
      }, 300);
      return;
    }

    persistAndNotify(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getClientSnapshot();
    setTheme(current === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, mounted, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
