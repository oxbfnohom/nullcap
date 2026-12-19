import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Clean-Room React Bits (TS-TW) Cryptographic UI Primitives for NullCap
 * Inspired by reactbits.dev (DecryptedText, StarBorder, GlareHover, ShinyText, ElectricBorder, AnimatedList).
 * Engineered with zero extra dependencies (React 19 + Tailwind v4 + Framer Motion) and full prefers-reduced-motion support.
 */

const CIPHER_CHARS = '0123456789ABCDEFabcdef#%&*+=?/';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ==========================================================================
   1. DecryptedText — Cipher-to-plaintext decode effect for FHE handles,
      KMS decryptions & 135-byte AnomaPay PayAddresses
   ========================================================================== */
export interface DecryptedTextProps {
  text: string;
  speed?: number;
  maxIterations?: number;
  sequential?: boolean;
  characters?: string;
  className?: string;
  encryptedClassName?: string;
  animateOn?: 'hover' | 'view' | 'both' | 'change';
}

export function DecryptedText({
  text,
  speed = 28,
  maxIterations = 8,
  sequential = true,
  characters = CIPHER_CHARS,
  className = '',
  encryptedClassName = 'opacity-65 text-sky-400',
  animateOn = 'both',
}: DecryptedTextProps) {
  const [displayText, setDisplayText] = useState<string>(text);
  const [isScrambling, setIsScrambling] = useState<boolean>(false);
  const [revealedCount, setRevealedCount] = useState<number>(text.length);
  const timerRef = useRef<number | null>(null);
  const hasRunOnMount = useRef<boolean>(false);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const runDecrypt = (target: string) => {
    stopTimer();
    if (!target || prefersReducedMotion()) {
      setDisplayText(target);
      setRevealedCount(target.length);
      setIsScrambling(false);
      return;
    }

    setIsScrambling(true);
    let step = 0;
    const len = target.length;
    const stepStride = Math.max(1, Math.ceil(len / 22));

    timerRef.current = window.setInterval(() => {
      step += 1;
      const revealed = sequential
        ? Math.min(len, step * stepStride)
        : step >= maxIterations
          ? len
          : 0;

      if (revealed >= len) {
        stopTimer();
        setDisplayText(target);
        setRevealedCount(len);
        setIsScrambling(false);
        return;
      }

      let next = '';
      for (let i = 0; i < len; i += 1) {
        const ch = target[i];
        if (i < revealed || ch === ' ' || ch === '.' || ch === '-' || ch === ':') {
          next += ch;
        } else {
          next += characters[Math.floor(Math.random() * characters.length)];
        }
      }
      setDisplayText(next);
      setRevealedCount(revealed);
    }, speed);
  };

  useEffect(() => {
    if (animateOn === 'view' || animateOn === 'both' || animateOn === 'change') {
      if (!hasRunOnMount.current || animateOn === 'change') {
        hasRunOnMount.current = true;
        runDecrypt(text);
      } else {
        setDisplayText(text);
        setRevealedCount(text.length);
      }
    } else {
      setDisplayText(text);
      setRevealedCount(text.length);
    }
    return stopTimer;
  }, [text, animateOn]);

  const handleMouseEnter = () => {
    if (animateOn === 'hover' || animateOn === 'both') {
      runDecrypt(text);
    }
  };

  return (
    <span
      className={`inline-block align-baseline tabular-nums ${className}`}
      onMouseEnter={handleMouseEnter}
      aria-label={text}
    >
      <span aria-hidden="true">
        {isScrambling ? (
          <>
            <span>{displayText.slice(0, revealedCount)}</span>
            <span className={encryptedClassName}>{displayText.slice(revealedCount)}</span>
          </>
        ) : (
          displayText
        )}
      </span>
    </span>
  );
}

/* ==========================================================================
   2. StarBorder — Disciplined hairline orbital glow around 1-2 focal CTAs
   ========================================================================== */
export interface StarBorderProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  color?: string;
  speed?: string;
  radius?: string;
}

export function StarBorder({
  children,
  className = '',
  innerClassName = '',
  color = 'rgba(0, 153, 255, 0.85)',
  speed = '6.5s',
  radius = '16px',
}: StarBorderProps) {
  return (
    <div
      className={`rb-star-border ${className}`}
      style={
        {
          '--rb-star-color': color,
          '--rb-star-speed': speed,
          borderRadius: radius,
        } as React.CSSProperties
      }
    >
      <div className="rb-star-beam rb-star-beam-bottom" aria-hidden="true" />
      <div className="rb-star-beam rb-star-beam-top" aria-hidden="true" />
      <div
        className={`rb-star-inner ${innerClassName}`}
        style={{ borderRadius: `calc(${radius} - 1.5px)` }}
      >
        {children}
      </div>
    </div>
  );
}

/* ==========================================================================
   3. GlareHover — Subtle diagonal metallic light sheen on tactile cards
   ========================================================================== */
export interface GlareHoverProps {
  children: React.ReactNode;
  className?: string;
  glareColor?: string;
  glareOpacity?: number;
  glareAngle?: number;
}

export function GlareHover({
  children,
  className = '',
  glareColor = 'rgba(255, 255, 255, 0.22)',
  glareOpacity = 1,
  glareAngle = -30,
}: GlareHoverProps) {
  return (
    <div
      className={`rb-glare-hover ${className}`}
      style={
        {
          '--rb-glare-color': glareColor,
          '--rb-glare-opacity': glareOpacity,
          '--rb-glare-angle': `${glareAngle}deg`,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}

/* ==========================================================================
   4. ShinyText — Restrained metallic highlight sweep on live status badges
   ========================================================================== */
export interface ShinyTextProps {
  text: string;
  disabled?: boolean;
  speed?: number;
  className?: string;
}

export function ShinyText({
  text,
  disabled = false,
  speed = 4.2,
  className = '',
}: ShinyTextProps) {
  return (
    <span
      className={`rb-shiny-text ${disabled ? 'rb-shiny-disabled' : ''} ${className}`}
      style={{ '--rb-shiny-duration': `${speed}s` } as React.CSSProperties}
    >
      {text}
    </span>
  );
}

/* ==========================================================================
   5. ElectricBorder — Semantic DANGER-ONLY crackling perimeter alert
      (renders zero SVG filter overhead when active=false)
   ========================================================================== */
export interface ElectricBorderProps {
  children: React.ReactNode;
  active?: boolean;
  color?: string;
  className?: string;
  radius?: string;
}

export function ElectricBorder({
  children,
  active = false,
  color = '#f43f5e',
  className = '',
  radius = '16px',
}: ElectricBorderProps) {
  const rawId = useId();
  const filterId = `rb-elec-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  if (!active) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      className={`rb-electric-wrap ${className}`}
      style={{ '--rb-electric-color': color, borderRadius: radius } as React.CSSProperties}
    >
      <svg className="rb-electric-svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="turbulence"
              baseFrequency="0.025 0.08"
              numOctaves="2"
              seed="3"
              result="noise"
            >
              <animate
                attributeName="baseFrequency"
                values="0.022 0.07;0.032 0.11;0.022 0.07"
                dur="1.6s"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.5" />
          </filter>
        </defs>
      </svg>
      <div
        className="rb-electric-ring"
        style={{ filter: `url(#${filterId})`, borderRadius: radius }}
        aria-hidden="true"
      />
      <div className="rb-electric-glow" style={{ borderRadius: radius }} aria-hidden="true" />
      <div className="rb-electric-body" style={{ borderRadius: radius }}>
        {children}
      </div>
    </div>
  );
}

/* ==========================================================================
   6. AnimatedList — Exponential ease-out rows with subtle scroll fade mask
   ========================================================================== */
export interface AnimatedListProps<T> {
  items: T[];
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  className?: string;
  maxHeight?: number;
  emptyState?: React.ReactNode;
}

export function AnimatedList<T>({
  items,
  keyExtractor,
  renderItem,
  className = '',
  maxHeight,
  emptyState,
}: AnimatedListProps<T>) {
  if (items.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div
      className={`rb-animated-list ${maxHeight ? 'rb-animated-list-scroll' : ''} ${className}`}
      style={maxHeight ? { maxHeight } : undefined}
    >
      {items.map((item, idx) => (
        <motion.div
          key={keyExtractor(item, idx)}
          initial={{ opacity: 0, y: 8, filter: 'blur(2px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.24,
            delay: Math.min(idx * 0.035, 0.22),
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          {renderItem(item, idx)}
        </motion.div>
      ))}
    </div>
  );
}
