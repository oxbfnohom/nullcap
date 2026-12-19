import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { FRAMER_EASE } from '../MotionPrimitives';

export interface CommandAction {
  id: string;
  group: 'Anti-Drain & Security' | 'Privacy & Finance' | 'Navigation & Mode';
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: CommandAction[];
}

/**
 * 21st.dev / Linear-inspired Global Command Palette (Ctrl+K / ⌘K).
 * Zero external dependencies, full keyboard navigation (↑/↓/Enter/Esc),
 * WCAG AA contrast across Dark Obsidian & Warm Swiss Light themes.
 */
export function CommandPalette({ open, onClose, actions }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
    }
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        const chosen = filtered[activeIndex];
        onClose();
        chosen.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  // Group filtered items preserving order
  const groups = useMemo(() => {
    const map = new Map<string, Array<{ action: CommandAction; flatIdx: number }>>();
    filtered.forEach((action, flatIdx) => {
      const list = map.get(action.group) || [];
      list.push({ action, flatIdx });
      map.set(action.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmdk-backdrop"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-md px-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-label="NullCap Quick Command Palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: FRAMER_EASE }}
          onClick={onClose}
        >
          <motion.div
            key="cmdk-panel"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-2xl"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: FRAMER_EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 border-b border-[var(--border-color)] px-4 py-3.5">
              <Search size={16} className="shrink-0 text-[var(--ink-muted)]" />
              <input
                ref={inputRef}
                id="cmdkSearchInput"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to action, scan a scam link, test revoke, or switch mode..."
                aria-label="Search NullCap commands"
                className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
              >
                <X size={13} />
              </button>
            </div>

            {/* Action List */}
            <div className="max-h-[54vh] overflow-y-auto p-2">
              {groups.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
                  No matching action for &ldquo;{query}&rdquo;. Try typing <code>scam</code>,{' '}
                  <code>revoke</code>, <code>anoma</code>, <code>mcp</code>, or <code>simple</code>.
                </div>
              ) : (
                groups.map(([groupName, entries]) => (
                  <div key={groupName} className="mb-2 last:mb-0">
                    <div className="px-3 py-1.5 font-mono text-[0.66rem] uppercase tracking-wider text-[var(--ink-subtle)]">
                      {groupName}
                    </div>
                    <div className="space-y-0.5">
                      {entries.map(({ action, flatIdx }) => {
                        const isActive = flatIdx === activeIndex;
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => {
                              onClose();
                              action.run();
                            }}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                              isActive
                                ? 'bg-[var(--blue-bg)] text-[var(--ink)]'
                                : 'text-[var(--ink)] hover:bg-[var(--surface-2)]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  isActive
                                    ? 'border-[var(--blue-border)] bg-[var(--surface-solid)] text-[var(--blue-fg)]'
                                    : 'border-[var(--border-color)] bg-[var(--surface-2)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {action.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold leading-snug truncate">
                                  {action.title}
                                </div>
                                <div className="text-[0.72rem] text-[var(--ink-muted)] truncate">
                                  {action.subtitle}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {action.shortcut && (
                                <kbd className="rounded border border-[var(--border-color)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[0.65rem] text-[var(--ink-muted)]">
                                  {action.shortcut}
                                </kbd>
                              )}
                              {isActive && (
                                <CornerDownLeft size={13} className="text-[var(--blue-fg)]" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Crisp Keyboard Hint Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] bg-[var(--surface-2)] px-4 py-2 font-mono text-[0.66rem] text-[var(--ink-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Execute</span>
                <span>Esc Close</span>
              </div>
              <span>NullCap Quick Command · ⌘K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
