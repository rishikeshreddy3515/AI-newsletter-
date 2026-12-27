'use client';

import React, { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Sun, Moon, LogIn, LogOut, SlidersHorizontal, Menu, X } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";

interface GlassNavbarProps {
  logo?: string;
  navItems?: string[];
  showLogo?: boolean;
}

const defaultProps = {
  logo: "AI Morning Brief",
  navItems: ["Home", "Saved", "Archive"],
  showLogo: true,
};

function NavPendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="inline-block w-1.5 h-1.5 rounded-full bg-sage animate-pulse ml-1.5 align-middle"
    />
  );
}

export default function GlassNavbar({
  logo = defaultProps.logo,
  navItems = defaultProps.navItems,
  showLogo = defaultProps.showLogo,
}: GlassNavbarProps) {
  const pathname = usePathname();
  const { theme, mounted, toggleTheme } = useTheme();
  const { user, loading, openAuthModal, signOutUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const getHref = (item: string) => {
    if (item === "Home") return "/";
    if (item === "Read") return "/read";
    if (item === "Saved") return "/read-later";
    if (item === "Archive") return "/archive";
    if (item === "Preferences") return "/preferences";
    if (item === "Dev") return "/dev";
    return `/${item.toLowerCase()}`;
  };

  return (
    <div className="relative w-full flex flex-col items-center justify-center p-4 md:p-8 z-50">
      <nav className="relative w-full max-w-6xl h-14 md:h-16 bg-card/85 backdrop-blur-xl border border-border-subtle rounded-full flex items-center justify-between px-4 md:px-8 shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] z-10">

        <div className="flex items-center gap-2.5 text-foreground font-semibold text-sm sm:text-base md:text-lg min-w-0">
          {showLogo && (
            <Link href="/" prefetch={true} className="flex items-center justify-center text-sage transition-transform duration-300 hover:rotate-180 cursor-pointer shrink-0">
              <Sparkles size={22} strokeWidth={2} />
            </Link>
          )}
          <Link href="/" prefetch={true} className="font-semibold tracking-tight truncate">
            {logo}
          </Link>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-1.5">
            {navItems.map((item, index) => {
              const href = getHref(item);
              const isActive = pathname === href;

              return (
                <Link
                  key={index}
                  href={href}
                  prefetch={true}
                  className={`font-medium text-sm px-4 py-2 rounded-full transition-colors duration-200 relative hover:-translate-y-0.5 ${
                    isActive
                      ? 'bg-surface-active text-sage font-bold shadow-[0_0_20px_-6px_rgba(var(--glow-rgb),0.35)] border border-border-subtle'
                      : 'hover:bg-foreground/5 text-text-muted hover:text-foreground border border-transparent'
                  }`}
                >
                  {item}
                  <NavPendingIndicator />
                </Link>
              );
            })}
          </div>

          {!loading && (
            user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/preferences"
                  prefetch={true}
                  title="Brief & Email Preferences"
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    pathname === '/preferences'
                      ? 'bg-surface-active text-sage border-sage/40'
                      : 'bg-surface-active/70 text-foreground border-border-subtle hover:border-sage/40'
                  }`}
                >
                  <SlidersHorizontal size={13} className="text-sage" />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {user.display_name || user.email.split('@')[0]}
                  </span>
                  {!user.onboarding_completed && (
                    <span className="w-2 h-2 rounded-full bg-gold animate-pulse" title="Complete preferences" />
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-active/80 text-text-muted hover:text-red-400 hover:border-red-400/40 transition-colors cursor-pointer"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-foreground text-background font-bold text-xs hover:opacity-90 transition-opacity cursor-pointer"
              >
                <LogIn size={13} />
                <span>Sign In</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={mounted ? (theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
            title={mounted ? (theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-active/80 text-foreground hover:border-sage/50 hover:text-sage hover:shadow-[0_0_16px_-4px_rgba(var(--glow-rgb),0.35)] transition-colors duration-200 cursor-pointer"
          >
            <Sun
              size={16}
              className={`absolute transition-all duration-300 ${
                mounted && theme === 'dark'
                  ? 'scale-100 rotate-0 opacity-100'
                  : 'scale-50 -rotate-90 opacity-0'
              }`}
            />
            <Moon
              size={16}
              className={`absolute transition-all duration-300 ${
                mounted && theme === 'light'
                  ? 'scale-100 rotate-0 opacity-100'
                  : 'scale-50 rotate-90 opacity-0'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            className="md:hidden flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-active/80 text-foreground hover:border-sage/50 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="md:hidden w-full max-w-6xl mt-2 p-3 rounded-2xl bg-card/95 backdrop-blur-xl border border-border-subtle shadow-xl flex flex-wrap items-center justify-between gap-2 z-20">
          <div className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item, index) => {
              const href = getHref(item);
              const isActive = pathname === href;
              return (
                <Link
                  key={index}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`text-xs font-medium px-3.5 py-2 rounded-full border transition-colors ${
                    isActive
                      ? 'bg-surface-active text-sage font-bold border-sage/40'
                      : 'text-text-muted hover:text-foreground border-border-subtle'
                  }`}
                >
                  {item}
                </Link>
              );
            })}
          </div>
          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void signOutUser();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border-subtle text-xs text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <LogOut size={13} /> Sign Out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
