'use client';

import React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface GlassNavbarProps {
  logo?: string;
  navItems?: string[];
  showLogo?: boolean;
}

const defaultProps = {
  logo: "AI Morning Brief",
  navItems: ["Home", "Saved", "Dev"],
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
  showLogo = defaultProps.showLogo 
}: GlassNavbarProps) {
  const pathname = usePathname();
  const { theme, mounted, toggleTheme } = useTheme();

  const getHref = (item: string) => {
    if (item === "Home") return "/";
    if (item === "Read") return "/read";
    if (item === "Saved") return "/read-later";
    if (item === "Dev") return "/dev";
    return `/${item.toLowerCase()}`;
  };

  return (
    <div className="relative w-full flex items-center justify-center p-4 md:p-8 overflow-hidden z-50">
      <nav className="relative w-full max-w-6xl h-14 md:h-16 bg-card/85 backdrop-blur-xl border border-border-subtle rounded-full flex items-center justify-between px-4 md:px-8 shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] z-10">
        
        <div className="flex items-center gap-3 text-foreground font-semibold text-base md:text-lg">
          {showLogo && (
            <Link href="/" prefetch={true} className="flex items-center justify-center text-sage transition-transform duration-300 hover:rotate-180 cursor-pointer">
              <Sparkles size={24} strokeWidth={2} />
            </Link>
          )}
          <Link href="/" prefetch={true} className="font-semibold tracking-tight hidden sm:block">
            {logo}
          </Link>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 md:gap-5">
          {navItems.map((item, index) => {
            const href = getHref(item);
            const isActive = pathname === href;
            
            return (
              <Link
                key={index}
                href={href}
                prefetch={true}
                className={`font-medium text-xs md:text-sm px-3 py-1.5 md:px-5 md:py-2 rounded-full transition-colors duration-200 relative overflow-hidden hover:-translate-y-0.5 ${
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

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={mounted ? (theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
            title={mounted ? (theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
            className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-active/80 text-foreground hover:border-sage/50 hover:text-sage hover:shadow-[0_0_16px_-4px_rgba(var(--glow-rgb),0.35)] transition-colors duration-200 cursor-pointer"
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
        </div>
      </nav>
    </div>
  );
}
