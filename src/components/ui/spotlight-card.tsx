'use client';

import React, { useRef, ReactNode, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface GlowCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: 'sage' | 'gold' | 'soft-sage';
  size?: 'sm' | 'md' | 'lg' | 'full';
  width?: string | number;
  height?: string | number;
  customSize?: boolean;
}

const glowColorMap = {
  sage: '230, 190, 120',
  gold: '230, 190, 120',
  'soft-sage': '230, 190, 120',
};

const sizeMap = {
  sm: 'w-48 h-64',
  md: 'w-64 h-80',
  lg: 'w-80 h-96',
  full: 'w-full h-full',
};

const GlowCard: React.FC<GlowCardProps> = ({
  children,
  className = '',
  glowColor = 'sage',
  size = 'md',
  width,
  height,
  customSize = false,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || e.pointerType === 'touch') return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--gc-x', `${(clientX - rect.left).toFixed(1)}px`);
      el.style.setProperty('--gc-y', `${(clientY - rect.top).toFixed(1)}px`);
      el.style.setProperty('--gc-opacity', '1');
    });
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    el.style.setProperty('--gc-opacity', '0');
  };

  const rgb = glowColorMap[glowColor];
  const inlineStyles: React.CSSProperties = {
    ...(width !== undefined ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
    ...(height !== undefined ? { height: typeof height === 'number' ? `${height}px` : height } : {}),
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={inlineStyles}
      className={cn(
        customSize ? '' : sizeMap[size],
        'rounded-[24px] relative grid p-8 gap-4 overflow-hidden shadow-sm border border-border-subtle bg-card backdrop-blur-md transition-colors',
        className
      )}
    >
      {/* Local GPU-cheap radial spotlight without background-attachment: fixed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: 'var(--gc-opacity, 0)',
          background: `radial-gradient(320px circle at var(--gc-x, 50%) var(--gc-y, 50%), rgba(var(--glow-rgb, ${rgb}), 0.16), transparent 70%)`,
        }}
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
};

export { GlowCard };
