import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  CreditCard,
  EyeOff,
  Play,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { FRAMER_EASE, SPRING_SNAPPY } from '../MotionPrimitives';

export interface BeginnerGuideTourProps {
  open: boolean;
  step: number;
  hideAmounts: boolean;
  onStepChange: (nextStep: number) => void;
  onClose: () => void;
  onRunPhishingDemo: () => void;
  onRunSafeSiteDemo: () => void;
  onToggleEncryptedView: () => void;
  onOpenSimpleMode: () => void;
  onOpenDocs: () => void;
}

const TOTAL_STEPS = 5;

export function BeginnerGuideTour({
  open,
  step,
  hideAmounts,
  onStepChange,
  onClose,
  onRunPhishingDemo,
  onRunSafeSiteDemo,
  onToggleEncryptedView,
  onOpenSimpleMode,
  onOpenDocs,
}: BeginnerGuideTourProps) {
  const safeStep = Math.max(0, Math.min(TOTAL_STEPS - 1, step));

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="beginner-guide-tour"
          role="dialog"
          aria-label="Interactive Beginner Walkthrough"
          initial={{ opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.97 }}
          transition={SPRING_SNAPPY}
          className="rb-tour-dock"
        >
          {/* Progress Bar */}
          <div className="rb-tour-progress-track" aria-hidden="true">
            <motion.div
              className="rb-tour-progress-fill"
              animate={{ width: `${((safeStep + 1) / TOTAL_STEPS) * 100}%` }}
              transition={{ duration: 0.25, ease: FRAMER_EASE }}
            />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="badge-inline blue">
                <Compass size={11} />
                STEP {safeStep + 1} / {TOTAL_STEPS}
              </span>
              <span className="font-mono text-[0.68rem] uppercase tracking-wider text-[var(--ink-subtle)] truncate">
                INTERACTIVE BEGINNER GUIDE
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close beginner guide"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-color)] bg-[var(--surface-2)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>

          {/* Dynamic Step Content */}
          <motion.div
            key={`tour-step-${safeStep}`}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, ease: FRAMER_EASE }}
            className="space-y-2.5"
          >
            {safeStep === 0 && (
              <>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} style={{ color: 'var(--green-fg)', flexShrink: 0 }} />
                  <h3 className="m-0 text-sm sm:text-[0.95rem] font-semibold text-[var(--ink)]">
                    Why Use NullCap? 3 Concrete Benefits for Everyday Users
                  </h3>
                </div>
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  NullCap protects your crypto &amp; AI bots on BNB Chain without needing technical skills:
                </p>
                <ul className="m-0 pl-4 space-y-1 text-xs text-[var(--ink)] leading-relaxed">
                  <li><strong>Zero Wallet Drain:</strong> Stops fake lookalike links, Seaport $0 traps &amp; EIP-7702 sweepers before you sign.</li>
                  <li><strong>Private Balance &amp; IP:</strong> Hides your real cUSDT balance (Zama FHE) and hides your IP across 5 Nym hops.</li>
                  <li><strong>Safe AI Spending:</strong> Give AI bots a capped virtual card so even a $50 prompt hack settles <strong>$0</strong>.</li>
                </ul>
              </>
            )}

            {safeStep === 1 && (
              <>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} style={{ color: 'var(--pink-fg)', flexShrink: 0 }} />
                  <h3 className="m-0 text-sm sm:text-[0.95rem] font-semibold text-[var(--ink)]">
                    How to Stop Scams Before Connecting Your Wallet
                  </h3>
                </div>
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  We just opened <strong>ANTI-DRAIN</strong> above. Paste any website link, <code>0x</code> wallet, or transaction before clicking confirm. Try it live right now:
                </p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <button
                    type="button"
                    className="pill pill-pink"
                    style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                    onClick={onRunPhishingDemo}
                  >
                    <Play size={11} /> Test Blocking Fake Scam Link
                  </button>
                  <button
                    type="button"
                    className="pill pill-lime"
                    style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                    onClick={onRunSafeSiteDemo}
                  >
                    <CheckCircle2 size={11} /> Test Verified Safe Site
                  </button>
                </div>
              </>
            )}

            {safeStep === 2 && (
              <>
                <div className="flex items-center gap-2">
                  <CreditCard size={17} style={{ color: 'var(--blue-fg)', flexShrink: 0 }} />
                  <h3 className="m-0 text-sm sm:text-[0.95rem] font-semibold text-[var(--ink)]">
                    How Private Balances &amp; Invisible AI Spending Caps Work
                  </h3>
                </div>
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Look at <strong>Your Private Vault</strong> above. Only you can unlock your real <code>cUSDT</code> balance via Zama KMS — strangers on BscScan only see unreadable ciphertext so MEV bots can&apos;t front-run you.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    className="pill pill-blue"
                    style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                    onClick={onToggleEncryptedView}
                  >
                    <EyeOff size={12} />
                    {hideAmounts ? 'Switch Back to Your Decrypted View' : 'See What Strangers See on BscScan'}
                  </button>
                </div>
              </>
            )}

            {safeStep === 3 && (
              <>
                <div className="flex items-center gap-2">
                  <Terminal size={17} style={{ color: 'var(--orange-fg)', flexShrink: 0 }} />
                  <h3 className="m-0 text-sm sm:text-[0.95rem] font-semibold text-[var(--ink)]">
                    Plug NullCap Into Your Own AI Agent in 1 Click
                  </h3>
                </div>
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  We just opened the <strong>Universal MCP Hub</strong> above. Pick <strong>Claude Code</strong>, <strong>OpenAI Codex</strong>, <strong>Hermes</strong>, or <strong>Other</strong> — click Copy once and your own AI automatically gains 22 anti-drain, revoke &amp; private payment tools.
                </p>
              </>
            )}

            {safeStep === 4 && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={17} style={{ color: 'var(--green-fg)', flexShrink: 0 }} />
                  <h3 className="m-0 text-sm sm:text-[0.95rem] font-semibold text-[var(--ink)]">
                    You&apos;re Ready! Choose Your Preferred Mode
                  </h3>
                </div>
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Want the simplest 3-button playground with zero crypto jargon? Try <strong>SIMPLE MODE</strong>. Want full use cases, architecture &amp; contract docs? Open <strong>Documentation</strong> in the footer anytime.
                </p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <button
                    type="button"
                    className="pill pill-lime"
                    style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                    onClick={() => {
                      onClose();
                      onOpenSimpleMode();
                    }}
                  >
                    Open Simple Mode
                  </button>
                  <button
                    type="button"
                    className="pill"
                    style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                    onClick={() => {
                      onClose();
                      onOpenDocs();
                    }}
                  >
                    <BookOpen size={12} /> Read Full Docs
                  </button>
                </div>
              </>
            )}
          </motion.div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[var(--border-color)]">
            <button
              type="button"
              className="link-subtle text-xs"
              onClick={onClose}
            >
              Skip Tour
            </button>
            <div className="flex items-center gap-1.5">
              {safeStep > 0 && (
                <button
                  type="button"
                  className="pill"
                  style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                  onClick={() => onStepChange(safeStep - 1)}
                >
                  <ArrowLeft size={12} /> Back
                </button>
              )}
              {safeStep < TOTAL_STEPS - 1 ? (
                <button
                  type="button"
                  className="pill pill-lime"
                  style={{ padding: '4px 12px', fontSize: '0.72rem' }}
                  onClick={() => onStepChange(safeStep + 1)}
                >
                  Next <ArrowRight size={12} />
                </button>
              ) : (
                <button
                  type="button"
                  className="pill pill-lime"
                  style={{ padding: '4px 12px', fontSize: '0.72rem' }}
                  onClick={onClose}
                >
                  Done ✓
                </button>
              )}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
