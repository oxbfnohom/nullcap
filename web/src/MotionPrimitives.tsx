import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Globe,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wifi,
} from 'lucide-react';

export const FRAMER_EASE = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 32,
  mass: 0.7,
};

export const SPRING_CARD = {
  type: 'spring' as const,
  stiffness: 220,
  damping: 22,
  mass: 0.58,
};

export const SPRING_MAGNETIC = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 20,
  mass: 0.42,
};

/**
 * Interactive Framer/Linear-style architectural dot-grid + parallax aurora orbs.
 * Zero React re-renders: pointer coordinates write directly to CSS vars --gx/--gy.
 */
export function AmbientInteractiveCanvas() {
  const glowRef = useRef<HTMLDivElement | null>(null);
  const { scrollY } = useScroll();
  const orb1Y = useTransform(scrollY, [0, 1200], [0, -140]);
  const orb2Y = useTransform(scrollY, [0, 1200], [0, -90]);

  useEffect(() => {
    const updatePos = (clientX: number, clientY: number) => {
      const el = glowRef.current;
      if (!el) return;
      el.style.setProperty('--gx', `${clientX}px`);
      el.style.setProperty('--gy', `${clientY}px`);
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      updatePos(e.clientX, e.clientY);
    };
    const onMouse = (e: MouseEvent) => updatePos(e.clientX, e.clientY);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('mousemove', onMouse, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('mousemove', onMouse);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle architectural dot matrix */}
      <div className="ambient-dot-grid" />
      {/* Cursor-illuminated electric dot glow */}
      <div ref={glowRef} className="ambient-dot-glow" />
      {/* Scroll-parallax atmospheric orbs */}
      <motion.div className="ambient-orb ambient-orb-blue" style={{ y: orb1Y }} />
      <motion.div className="ambient-orb ambient-orb-emerald" style={{ y: orb2Y }} />
    </div>
  );
}

/**
 * Razor-thin GPU scroll progress hairline pinned to top of viewport.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 34,
    restDelta: 0.001,
  });

  return <motion.div className="scroll-progress-bar" style={{ scaleX }} aria-hidden="true" />;
}

/**
 * Editorial masked word-by-word kinetic reveal for display headlines.
 */
export function KineticWords({
  text,
  accentText,
  className,
}: {
  text: string;
  accentText?: string;
  className?: string;
}) {
  const words = text.trim().split(/\s+/);
  const accentWords = accentText ? accentText.trim().split(/\s+/) : [];

  return (
    <h1 className={className}>
      {words.map((word, idx) => (
        <span key={`w-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.26em] pb-[0.04em]">
          <motion.span
            className="inline-block"
            initial={{ y: '115%', opacity: 0, filter: 'blur(5px)' }}
            animate={{ y: '0%', opacity: 1, filter: 'blur(0px)' }}
            transition={{
              duration: 0.56,
              delay: 0.04 + idx * 0.055,
              ease: FRAMER_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
      {accentWords.length > 0 && (
        <span className="inline">
          {accentWords.map((word, idx) => (
            <span
              key={`a-${idx}`}
              className="inline-block overflow-hidden align-bottom mr-[0.24em] pb-[0.06em]"
            >
              <motion.span
                className="hl-lime inline-block"
                initial={{ y: '115%', opacity: 0, filter: 'blur(6px)' }}
                animate={{ y: '0%', opacity: 1, filter: 'blur(0px)' }}
                transition={{
                  duration: 0.58,
                  delay: 0.08 + (words.length + idx) * 0.055,
                  ease: FRAMER_EASE,
                }}
              >
                {word}
              </motion.span>
            </span>
          ))}
        </span>
      )}
    </h1>
  );
}

/**
 * Spring-rotating Theme Toggle button (Dark Obsidian <-> PureCSS Warm Paper).
 */
export function ThemeToggleButton({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark';
  onToggle: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      whileHover={{ scale: 1.02 }}
      className="pill"
      onClick={onToggle}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          className="inline-flex items-center gap-1.5"
          initial={{ opacity: 0, rotate: -35, scale: 0.78 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 35, scale: 0.78 }}
          transition={{ duration: 0.22, ease: FRAMER_EASE }}
        >
          {theme === 'light' ? (
            <>
              <Moon size={13} />
              <span>DARK</span>
            </>
          ) : (
            <>
              <Sun size={13} />
              <span>LIGHT</span>
            </>
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

/**
 * Zero-rerender pointer-attracted magnetic CTA button with spring micro-press & glow.
 */
export function MagneticButton({
  className,
  style,
  disabled,
  onClick,
  type = 'button',
  title,
  strength = 6.5,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  title?: string;
  strength?: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, SPRING_MAGNETIC);
  const y = useSpring(rawY, SPRING_MAGNETIC);

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(relX * strength * 2);
    rawY.set(relY * (strength * 1.35));
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      className={className}
      style={{ ...style, x, y }}
      disabled={disabled}
      onClick={onClick}
      title={title}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      whileHover={disabled ? undefined : { scale: 1.015 }}
      whileTap={disabled ? undefined : { scale: 0.965 }}
    >
      {children}
    </motion.button>
  );
}

/**
 * Smooth height + opacity accordion drawer (zero abrupt DOM pop).
 */
export function ExpandableDrawer({
  open,
  drawerKey,
  children,
}: {
  open: boolean;
  drawerKey: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false} mode="wait">
      {open && (
        <motion.div
          key={drawerKey}
          initial={{ opacity: 0, height: 0, y: -6 }}
          animate={{ opacity: 1, height: 'auto', y: 0 }}
          exit={{ opacity: 0, height: 0, y: -6 }}
          transition={{ duration: 0.3, ease: FRAMER_EASE }}
          style={{ overflow: 'hidden' }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Reactive Security/Verdict reveal: crisp glide for safe, sharp tactile micro-shake for blocked/leak.
 */
export function VerdictMotionBox({
  verdictKey,
  alert = false,
  className,
  style,
  children,
}: {
  verdictKey: string;
  alert?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      key={verdictKey}
      className={className}
      style={style}
      initial={alert ? { opacity: 0, y: 8, scale: 0.98 } : { opacity: 0, y: 8, scale: 0.99 }}
      animate={
        alert
          ? {
              opacity: 1,
              y: 0,
              scale: 1,
              x: [0, -6, 6, -4, 3, -1, 0],
            }
          : {
              opacity: 1,
              y: 0,
              scale: 1,
              x: 0,
            }
      }
      transition={{
        duration: alert ? 0.48 : 0.34,
        ease: FRAMER_EASE,
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Zero-rerender cursor spotlight card with optional rotating Conic Border Beam.
 */
export function SpotlightCard({
  className = 'brut',
  style,
  children,
  delay = 0,
  beam = false,
}: {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  delay?: number;
  beam?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <motion.div
      ref={ref}
      className={`${className} spotlight-surface ${beam ? 'border-beam-card' : ''}`}
      style={style}
      onPointerMove={handleMove}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.44, delay, ease: FRAMER_EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * 3D Holographic Metallic Obsidian Virtual AI Card with rotating Conic Beam,
 * spring tilt (±11deg), iridescent specular foil, and depth-layered EMV chip.
 */
export function VirtualCard3D({
  className,
  cardKey,
  children,
}: {
  className: string;
  cardKey: string;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);

  const rawRotateX = useTransform(my, [0, 1], [11, -11]);
  const rawRotateY = useTransform(mx, [0, 1], [-12, 12]);

  const rotateX = useSpring(rawRotateX, SPRING_CARD);
  const rotateY = useSpring(rawRotateY, SPRING_CARD);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const py = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
    mx.set(px);
    my.set(py);
    el.style.setProperty('--cx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--cy', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--holo-pos', `${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    mx.set(0.5);
    my.set(0.5);
    const el = containerRef.current;
    if (el) {
      el.style.setProperty('--cx', '82%');
      el.style.setProperty('--cy', '14%');
      el.style.setProperty('--holo-pos', '50% 50%');
    }
  };

  return (
    <div style={{ perspective: 1150 }}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={cardKey}
          ref={containerRef}
          className={`${className} card-3d-tilt border-beam-card`}
          style={{
            rotateX,
            rotateY,
            transformStyle: 'preserve-3d',
          }}
          initial={{ opacity: 0, y: 12, scale: 0.97, rotateX: 8 }}
          animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
          exit={{ opacity: 0, y: -10, scale: 0.975, rotateX: -6 }}
          transition={{ duration: 0.34, ease: FRAMER_EASE }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className="card-holo-foil" aria-hidden="true" />
          <div className="card-glare" aria-hidden="true" />
          <div className="card-rim-glow" aria-hidden="true" />
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * LIVE CRYPTOGRAPHIC PRIVACY FLOW VISUALIZER (Animated SVG Data-Packet Beams)
 * Reacts visually in real-time to Pay $1 Privately, $50 Hack Blocked, 7702 Blocked, or Direct Leaky!
 */
export function PrivacyFlowVisualizer({
  agentLabel,
  mode,
  nymReady,
  nymExitIp,
  busy,
  eventKey,
  statusLabel,
}: {
  agentLabel: string;
  mode: 'idle' | 'private' | 'blocked' | 'leak';
  nymReady: boolean;
  nymExitIp?: string | null;
  busy: boolean;
  eventKey: string;
  statusLabel: string;
}) {
  const isBlocked = mode === 'blocked';
  const isLeak = mode === 'leak';
  const [focusedHop, setFocusedHop] = useState<number>(isBlocked ? 1 : 1);
  const packetSpeed = busy ? 1.15 : 2.3;

  const badgeClass = isBlocked
    ? 'pink'
    : isLeak
      ? 'orange'
      : mode === 'private'
        ? 'lime'
        : 'blue';

  const rail1Color = isBlocked ? '#f43f5e' : isLeak ? '#f59e0b' : '#0099ff';
  const rail2Color = isBlocked ? 'rgba(244,63,94,0.35)' : isLeak ? '#f43f5e' : '#22c55e';
  const rail3Color = isBlocked ? 'rgba(148,163,184,0.22)' : isLeak ? '#f43f5e' : '#34d399';

  const nodes = [
    {
      id: 'agent',
      step: '01',
      title: agentLabel || 'trading-bot.ai',
      sub: 'Ephemeral AI Key',
      payloadPill: isBlocked ? 'Hijack Attempt' : isLeak ? 'Plaintext Req' : 'EIP-712 Signed',
      inspector:
        'Hop 1 · AI signs with an ephemeral session key (AES-256-GCM encrypted at rest) — your owner seed phrase never touches the agent.',
      icon: Bot,
      tone: isBlocked ? 'rose' : isLeak ? 'amber' : 'blue',
      active: true,
    },
    {
      id: 'fhe',
      step: '02',
      title: 'Zama FHE + Guard',
      sub: isBlocked ? 'Threat Deflected' : isLeak ? 'Shield Bypassed' : 'euint64 · PII Scrub',
      payloadPill: isBlocked ? 'Clamped -> $0.00' : isLeak ? 'UNPROTECTED' : '0x9f…euint64',
      inspector:
        'Hop 2 · PII Scrubber strips emails/keys, 16-Vector Guard blocks drainers, and Zama FHEVM computes branchless FHE.select on encrypted euint64 caps.',
      icon: isBlocked || isLeak ? ShieldAlert : ShieldCheck,
      tone: isBlocked ? 'rose' : isLeak ? 'amber' : 'blue',
      active: true,
      pulseShield: isBlocked,
    },
    {
      id: 'nym',
      step: '03',
      title: 'Nym 5-Hop Mixnet',
      sub: isBlocked
        ? 'Isolated ($0 Sent)'
        : isLeak
          ? 'Real IP Exposed'
          : nymExitIp
            ? `Exit ${nymExitIp}`
            : nymReady
              ? 'Onion Tunnel Live'
              : 'Syncing Tunnel',
      payloadPill: isBlocked ? 'Traffic Halted' : isLeak ? 'Direct HTTPS' : '0% IP Leak',
      inspector:
        'Hop 3 · @nymproject/mix-fetch routes RPC & x402 calls through 5 Sphinx mixnet hops so RPC providers and merchants never see your real IP.',
      icon: Globe,
      tone: isBlocked ? 'muted' : isLeak ? 'rose' : 'emerald',
      active: !isBlocked,
    },
    {
      id: 'bsc',
      step: '04',
      title: 'BSC Testnet (97)',
      sub: isBlocked ? 'Vault Untouched' : isLeak ? 'Plaintext Visible' : 'ERC-7984 Settled',
      payloadPill: isBlocked ? '0.00 cUSDT Lost' : isLeak ? '5/5 Exposed' : 'Ciphertext Only',
      inspector:
        'Hop 4 · NullCapVault settles ERC-7984 cUSDT on BSC Testnet (97). Public BscScan sees only opaque euint64 handles; only Owner or FHE.allow Auditor can decrypt.',
      icon: Cpu,
      tone: isBlocked ? 'muted' : isLeak ? 'rose' : 'emerald',
      active: !isBlocked,
    },
  ] as const;

  const bridges = [
    {
      id: 'b1',
      label: isBlocked ? 'Intercept' : isLeak ? 'Raw HTTP' : 'PII Scrub',
      color: rail1Color,
      flowing: true,
      blockedCut: false,
      delay: 0,
    },
    {
      id: 'b2',
      label: isBlocked ? 'Halted' : isLeak ? 'No Mixnet' : '5-Hop Nym',
      color: rail2Color,
      flowing: !isBlocked,
      blockedCut: isBlocked,
      delay: packetSpeed * 0.34,
    },
    {
      id: 'b3',
      label: isBlocked ? 'Idle' : isLeak ? 'Public TX' : 'ERC-7984',
      color: rail3Color,
      flowing: !isBlocked,
      blockedCut: isBlocked,
      delay: packetSpeed * 0.68,
    },
  ] as const;

  const toneIconBox = (tone: string) => {
    if (tone === 'rose') return 'border-rose-500/45 bg-rose-500/12 text-rose-400';
    if (tone === 'amber') return 'border-amber-500/45 bg-amber-500/12 text-amber-400';
    if (tone === 'emerald') return 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400';
    if (tone === 'muted') return 'border-[var(--border-color)] bg-[var(--surface-2)] text-[var(--ink-subtle)]';
    return 'border-sky-500/40 bg-sky-500/12 text-sky-400';
  };

  const toneDot = (tone: string) => {
    if (tone === 'rose') return 'bg-rose-500';
    if (tone === 'amber') return 'bg-amber-400';
    if (tone === 'emerald') return 'bg-emerald-400';
    if (tone === 'muted') return 'bg-zinc-500/60';
    return 'bg-sky-400';
  };

  const tonePill = (tone: string) => {
    if (tone === 'rose') return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
    if (tone === 'amber') return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
    if (tone === 'emerald') return 'border-emerald-500/28 bg-emerald-500/10 text-emerald-400';
    if (tone === 'muted') return 'border-[var(--border-color)] bg-transparent text-[var(--ink-subtle)]';
    return 'border-sky-500/28 bg-sky-500/10 text-sky-400';
  };

  const activeNode = nodes[focusedHop] || nodes[1];

  return (
    <SpotlightCard className="brut mb-5 !p-4 sm:!p-5" delay={0.07}>
      {/* Top Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className={isBlocked || isLeak ? 'dot-warn' : 'dot-live'} />
          <span className="font-mono text-[0.72rem] font-semibold tracking-wide text-[var(--ink)]">
            Live Cryptographic Data Flow
          </span>
          <span className="hidden sm:inline font-mono text-[0.68rem] text-[var(--ink-subtle)]">
            · Click any hop to inspect visibility
          </span>
        </div>
        <motion.span
          key={`${mode}-${eventKey}`}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING_SNAPPY}
          className={`badge-inline ${badgeClass}`}
        >
          {busy ? 'STREAMING PACKETS...' : statusLabel}
        </motion.span>
      </div>

      {/* Connected 4-Node Schematic Pipeline (Desktop: true 7-col node-bridge-node; Mobile: clean vertical flow) */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)_72px_minmax(0,1fr)_72px_minmax(0,1fr)] items-stretch gap-2 md:gap-0">
        {nodes.map((node, idx) => {
          const Icon = node.icon;
          const isSelected = focusedHop === idx;
          const bridge = bridges[idx];
          return (
            <React.Fragment key={node.id}>
              {/* Architectural Node Card */}
              <motion.button
                type="button"
                onClick={() => setFocusedHop(idx)}
                onMouseEnter={() => setFocusedHop(idx)}
                className={`group relative flex flex-col justify-between text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[var(--border-strong)] bg-[var(--surface-2)] shadow-sm'
                    : 'border-[var(--border-color)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)]'
                }`}
                initial={{ opacity: 0, y: 8 }}
                animate={{
                  opacity: node.active ? 1 : 0.62,
                  y: 0,
                }}
                transition={{
                  duration: 0.3,
                  delay: idx * 0.04,
                  ease: FRAMER_EASE,
                }}
              >
                {/* Top step meta row */}
                <div className="flex items-center justify-between gap-2 w-full mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${toneIconBox(node.tone)}`}
                    >
                      <Icon size={15} />
                      {'pulseShield' in node && node.pulseShield && (
                        <span className="absolute -inset-1 rounded-lg border border-rose-500/60 animate-ping pointer-events-none" />
                      )}
                    </div>
                    <span className="font-mono text-[0.65rem] text-[var(--ink-subtle)]">
                      HOP {node.step}
                    </span>
                  </div>
                  <span className={`h-2 w-2 rounded-full ${toneDot(node.tone)}`} />
                </div>

                {/* Node title & subtitle */}
                <div className="min-w-0 mb-2.5">
                  <div className="text-[0.8rem] font-semibold leading-snug text-[var(--ink)] truncate">
                    {node.title}
                  </div>
                  <div className="font-mono text-[0.66rem] text-[var(--ink-muted)] truncate mt-0.5">
                    {node.sub}
                  </div>
                </div>

                {/* Transformed Payload State Pill */}
                <div
                  className={`inline-flex items-center self-start rounded-md border px-2 py-0.5 font-mono text-[0.64rem] font-medium truncate max-w-full ${tonePill(node.tone)}`}
                >
                  {node.payloadPill}
                </div>
              </motion.button>

              {/* Dedicated Inter-Node SVG Connector Bridge (ZERO overlap with cards!) */}
              {bridge && (
                <>
                  {/* Desktop Horizontal SVG Bridge */}
                  <div
                    className="hidden md:flex flex-col items-center justify-center px-0.5 select-none"
                    aria-hidden="true"
                  >
                    <span className="font-mono text-[0.58rem] uppercase tracking-wide text-[var(--ink-muted)] mb-1.5 whitespace-nowrap">
                      {bridge.label}
                    </span>
                    <svg className="w-full h-5 overflow-visible" viewBox="0 0 68 20">
                      {/* Base hairline */}
                      <line
                        x1="4"
                        y1="10"
                        x2="62"
                        y2="10"
                        stroke={bridge.color}
                        strokeOpacity={bridge.blockedCut ? '0.45' : '0.28'}
                        strokeWidth="1.5"
                        strokeDasharray={bridge.blockedCut ? '4 4' : undefined}
                      />
                      {/* Terminal chevron */}
                      {!bridge.blockedCut ? (
                        <path
                          d="M58 6.5 L63 10 L58 13.5"
                          fill="none"
                          stroke={bridge.color}
                          strokeOpacity="0.7"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : (
                        <g transform="translate(34, 10)">
                          <circle r="5.5" fill="var(--surface-solid)" stroke="#f43f5e" strokeWidth="1.4" />
                          <path d="M-2.2 -2.2 L2.2 2.2 M2.2 -2.2 L-2.2 2.2" stroke="#f43f5e" strokeWidth="1.4" strokeLinecap="round" />
                        </g>
                      )}
                      {/* Traveling Glowing Photon + Energy Trail */}
                      {bridge.flowing && (
                        <>
                          <motion.line
                            x1="4"
                            y1="10"
                            x2="62"
                            y2="10"
                            stroke={bridge.color}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeDasharray="16 58"
                            animate={{ strokeDashoffset: [74, 0] }}
                            transition={{
                              duration: packetSpeed,
                              delay: bridge.delay,
                              repeat: Infinity,
                              ease: 'linear',
                            }}
                          />
                          <motion.circle
                            cy="10"
                            r="3"
                            fill={bridge.color}
                            style={{ filter: `drop-shadow(0 0 6px ${bridge.color})` }}
                            animate={{ cx: [5, 61], opacity: [0.3, 1, 0.3] }}
                            transition={{
                              duration: packetSpeed,
                              delay: bridge.delay,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                          />
                        </>
                      )}
                    </svg>
                  </div>

                  {/* Mobile Vertical Connector */}
                  <div
                    className="flex md:hidden items-center justify-center gap-2 py-0.5 text-[0.64rem] font-mono text-[var(--ink-subtle)]"
                    aria-hidden="true"
                  >
                    <span className="h-3.5 w-px bg-[var(--border-strong)]" />
                    <span>{bridge.label}</span>
                  </div>
                </>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Interactive 1-Line Cryptographic Hop Inspector Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-2)]/60 px-3 py-2 font-mono text-[0.7rem] text-[var(--ink-muted)]">
        <span className="leading-relaxed">
          <strong className="text-[var(--ink)]">{activeNode.title}:</strong> {activeNode.inspector}
        </span>
      </div>
    </SpotlightCard>
  );
}

/**
 * Hardware-Precision Concentric Optical Security Radar Emblem (Zero SVG Pivot Wobble).
 * Uses a mathematically centered CSS conic-gradient sweep inside a masked reticle
 * + machined circular bezel so it looks razor-sharp even at 400% zoom.
 */
export function ShieldRadarBadge({
  status,
}: {
  status: 'idle' | 'safe' | 'blocked';
}) {
  const accent =
    status === 'blocked' ? '#fb7185' : status === 'safe' ? '#34d399' : '#38bdf8';
  const sweepRgb =
    status === 'blocked'
      ? '244, 63, 94'
      : status === 'safe'
        ? '34, 197, 94'
        : '0, 153, 255';

  return (
    <div
      className={`rb-radar-shell ${status === 'blocked' ? 'rb-radar-blocked' : ''}`}
      style={
        {
          '--rb-radar-accent': accent,
          '--rb-radar-rgb': sweepRgb,
          '--rb-radar-speed': status === 'blocked' ? '1.85s' : status === 'safe' ? '5.2s' : '3.8s',
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {/* Circular Clipped Conic Radar Sweep (mathematically centered on 50% 50%) */}
      <div className="rb-radar-disc">
        <div className="rb-radar-sweep" />
      </div>

      {/* Concentric Threat Pulse (only on active block) */}
      {status === 'blocked' && <div className="rb-radar-pulse" />}

      {/* Static Precision Optical Reticle */}
      <svg className="rb-radar-reticle" viewBox="0 0 52 52" fill="none">
        {/* Outer fine degree-tick dashed ring */}
        <circle
          cx="26"
          cy="26"
          r="21.5"
          stroke={accent}
          strokeOpacity="0.3"
          strokeWidth="1"
          strokeDasharray="2 3.2"
        />
        {/* Inner precision ring */}
        <circle
          cx="26"
          cy="26"
          r="14.5"
          stroke={accent}
          strokeOpacity="0.24"
          strokeWidth="0.9"
        />
        {/* Subtle orthogonal crosshair hairlines */}
        <line x1="26" y1="5" x2="26" y2="11" stroke={accent} strokeOpacity="0.28" strokeWidth="0.9" strokeLinecap="round" />
        <line x1="26" y1="41" x2="26" y2="47" stroke={accent} strokeOpacity="0.28" strokeWidth="0.9" strokeLinecap="round" />
        <line x1="5" y1="26" x2="11" y2="26" stroke={accent} strokeOpacity="0.28" strokeWidth="0.9" strokeLinecap="round" />
        <line x1="41" y1="26" x2="47" y2="26" stroke={accent} strokeOpacity="0.28" strokeWidth="0.9" strokeLinecap="round" />
      </svg>

      {/* Machined Center Icon Bezel (zero generic lightning icon) */}
      <div className="rb-radar-core">
        {status === 'blocked' ? (
          <ShieldAlert size={16} strokeWidth={2.1} style={{ color: accent }} />
        ) : status === 'safe' ? (
          <CheckCircle2 size={16} strokeWidth={2.1} style={{ color: accent }} />
        ) : (
          <ShieldCheck size={16} strokeWidth={2.0} style={{ color: accent }} />
        )}
      </div>
    </div>
  );
}

/**
 * Contactless NFC animated wave mark for the 3D Virtual AI Card.
 */
export function ContactlessWaves() {
  return (
    <span className="inline-flex items-center gap-1 text-white/55" aria-hidden="true">
      <motion.span
        animate={{ opacity: [0.45, 1, 0.45] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Wifi size={14} className="rotate-90" />
      </motion.span>
    </span>
  );
}

/**
 * Kinetic rolling numeric display (e.g. "91.25 cUSDT") using Framer Motion's `animate`.
 * Smoothly interpolates whenever balances change; zero animation when masked.
 */
export function AnimatedBalance({
  valueText,
  masked = false,
}: {
  valueText: string;
  masked?: boolean;
}) {
  const match = valueText.match(/^(-?\d+(?:\.\d+)?)(.*)$/);
  const numericTarget = match ? parseFloat(match[1]) : null;
  const suffix = match ? match[2] : '';
  const decimals = match && match[1].includes('.') ? match[1].split('.')[1].length : 2;

  const prevValRef = useRef<number | null>(numericTarget);
  const [displayNum, setDisplayNum] = useState<number | null>(numericTarget);
  const [flashDir, setFlashDir] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (masked || numericTarget === null) return;
    const from = prevValRef.current ?? numericTarget;
    if (Math.abs(from - numericTarget) < 0.0001) {
      setDisplayNum(numericTarget);
      return;
    }
    setFlashDir(numericTarget > from ? 'up' : 'down');
    const controls = animate(from, numericTarget, {
      duration: 0.65,
      ease: FRAMER_EASE,
      onUpdate: (latest) => setDisplayNum(latest),
    });
    prevValRef.current = numericTarget;
    const timer = setTimeout(() => setFlashDir(null), 680);
    return () => {
      controls.stop();
      clearTimeout(timer);
    };
  }, [numericTarget, masked]);

  if (masked || numericTarget === null || displayNum === null) {
    return <span>{valueText}</span>;
  }

  return (
    <span className={flashDir ? `num-flash-${flashDir}` : undefined}>
      {displayNum.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/**
 * Framer `layoutId` spring-sliding navigation tab or pill selector.
 */
export function SlidingTab({
  active,
  layoutGroup,
  onClick,
  children,
  className = 'tab',
  bgClassName = 'sliding-tab-bg',
}: {
  active: boolean;
  layoutGroup: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  bgClassName?: string;
}) {
  return (
    <button
      type="button"
      className={`${className} ${active ? 'active' : ''} sliding-tab-btn`}
      onClick={onClick}
    >
      {active && (
        <motion.span
          layoutId={layoutGroup}
          className={bgClassName}
          transition={SPRING_SNAPPY}
          aria-hidden="true"
        />
      )}
      <span className="sliding-tab-label">{children}</span>
    </button>
  );
}

/**
 * Staggered 4-Stage Privacy Pipeline Card with sequential ignite sweep.
 */
export function PipelineStageCard({
  index,
  isBad,
  children,
}: {
  index: number;
  isBad: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      className={`brut-soft pipeline-stage-card ${isBad ? 'stage-blocked' : 'stage-pass'}`}
      style={{ padding: '10px 12px' }}
      initial={{ opacity: 0, y: 14, scale: 0.95, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      whileHover={{ y: -2 }}
      transition={{
        duration: 0.38,
        delay: index * 0.09,
        ease: FRAMER_EASE,
      }}
    >
      {children}
    </motion.div>
  );
}
