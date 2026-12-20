import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { SPRING_SNAPPY } from '../MotionPrimitives';
import {
  DiscoveredWallet,
  POPULAR_BNB_WALLETS,
  PopularWalletMeta,
} from '../utils/walletProviders';
import { shortAddr } from '../types';

export interface WalletConnectModalProps {
  open: boolean;
  onClose: () => void;
  discoveredWallets: DiscoveredWallet[];
  connectedAddress: string | null;
  connectedWalletName: string | null;
  connectedWalletIcon?: string;
  connectedChainId: string | null;
  isReadOnlyWatch: boolean;
  busy: boolean;
  onConnectProvider: (wallet: DiscoveredWallet) => Promise<void>;
  onWatchAddress: (address: string) => void;
  onSwitchToBsc97: () => Promise<void>;
  onDisconnect: () => void;
}

function WalletBrandLogo({ id, name, color }: { id?: string; name: string; color: string }) {
  const key = `${id || ''} ${name}`.toLowerCase();

  if (key.includes('okx')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black border border-white/20" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="15" y="3" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="9" y="9" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="3" y="15" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="15" y="15" width="6" height="6" rx="1" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (key.includes('trust')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0500FF]/15 border border-[#3375BB]/45" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <defs>
            <linearGradient id="twGrad" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0094FF" />
              <stop offset="100%" stopColor="#0500FF" />
            </linearGradient>
          </defs>
          <path d="M12 2.5C9.4 4.7 6.6 5.6 4.5 5.8V11.6C4.5 16.4 7.7 19.7 12 21.5C16.3 19.7 19.5 16.4 19.5 11.6V5.8C17.4 5.6 14.6 4.7 12 2.5Z" fill="url(#twGrad)" />
          <path d="M12 5.2C10.1 6.7 8.1 7.4 6.5 7.6V11.5C6.5 15.1 8.8 17.6 12 19.1V5.2Z" fill="#00D1FF" fillOpacity="0.45" />
        </svg>
      </span>
    );
  }

  if (key.includes('binance')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#181A20] border border-[#F0B90B]/50" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="#F0B90B">
          <path d="M12 2.2L15.4 5.6L13.2 7.8L12 6.6L10.8 7.8L8.6 5.6L12 2.2Z" />
          <path d="M16.9 7.1L20.3 10.5L18.1 12.7L14.7 9.3L16.9 7.1Z" />
          <path d="M7.1 7.1L9.3 9.3L5.9 12.7L3.7 10.5L7.1 7.1Z" />
          <path d="M12 9.6L14.4 12L12 14.4L9.6 12L12 9.6Z" />
          <path d="M12 21.8L8.6 18.4L10.8 16.2L12 17.4L13.2 16.2L15.4 18.4L12 21.8Z" />
          <path d="M16.9 16.9L14.7 14.7L18.1 11.3L20.3 13.5L16.9 16.9Z" />
          <path d="M7.1 16.9L3.7 13.5L5.9 11.3L9.3 14.7L7.1 16.9Z" />
        </svg>
      </span>
    );
  }

  if (key.includes('coinbase')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0052FF]" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.2" fill="#FFFFFF" />
          <rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.6" fill="#0052FF" />
        </svg>
      </span>
    );
  }

  if (key.includes('bitget') || key.includes('bitkeep')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#00F0FF]" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M12.2 4.5H16.2L11.1 9.8L16.2 15.1H12.2L7.1 9.8L12.2 4.5Z" fill="#0A1018" />
          <path d="M11.8 19.5H7.8L12.9 14.2L7.8 8.9H11.8L16.9 14.2L11.8 19.5Z" fill="#0A1018" />
        </svg>
      </span>
    );
  }

  if (key.includes('metamask')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6851B]/18 border border-[#F6851B]/50" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path d="M21 3L13.1 8.9L14.6 5.3L21 3Z" fill="#E17726" />
          <path d="M3 3L10.8 9L9.4 5.3L3 3Z" fill="#E27625" />
          <path d="M14.6 5.3L13.1 8.9L17.4 10.7L19.6 7.7L21 3L14.6 5.3Z" fill="#F6851B" />
          <path d="M9.4 5.3L3 3L4.4 7.7L6.6 10.7L10.9 8.9L9.4 5.3Z" fill="#F6851B" />
          <path d="M6.6 10.7L5.1 15.8L9.6 16L10.9 8.9L6.6 10.7Z" fill="#E27625" />
          <path d="M17.4 10.7L13.1 8.9L14.4 16L18.9 15.8L17.4 10.7Z" fill="#E27625" />
          <path d="M10.9 8.9L9.6 16L12 17.5L14.4 16L13.1 8.9L10.9 8.9Z" fill="#F6851B" />
          <path d="M5.1 15.8L7.2 20.6L11.2 19.3L9.6 16L5.1 15.8Z" fill="#CD6116" />
          <path d="M18.9 15.8L14.4 16L12.8 19.3L16.8 20.6L18.9 15.8Z" fill="#CD6116" />
          <path d="M9.6 16L11.2 19.3H12.8L14.4 16L12 17.5L9.6 16Z" fill="#E4BFB0" />
          <path d="M10.2 19.3L12 20.8L13.8 19.3H10.2Z" fill="#233447" />
        </svg>
      </span>
    );
  }

  if (key.includes('rabby')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7084FF]" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M16.6 5.2C14.8 4.4 13 6.2 12.1 8.4C10.9 7.5 8.8 7.6 7.3 8.9C5.5 10.4 4.8 13.1 6 15.1C6.9 16.6 8.8 17.5 11.4 17.5H15.8C17.5 17.5 18.7 16.4 18.7 14.8C18.7 13.4 17.8 12.3 16.3 11.9C17.4 9.5 18.3 6 16.6 5.2Z" fill="#FFFFFF" />
          <circle cx="14.5" cy="13.5" r="1.05" fill="#7084FF" />
        </svg>
      </span>
    );
  }

  if (key.includes('phantom')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#AB9FF2]" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M12.2 4C8.1 4 4.8 7.5 4.8 11.8V16.6C4.8 18.2 6.2 19.2 7.5 18.4C8.3 17.9 9.1 17.3 9.7 17.3C10.4 17.3 10.9 18.5 12 18.5C13.2 18.5 13.6 17.3 14.3 17.3C14.9 17.3 15.6 18.2 16.6 18.2C18.1 18.2 19.2 16.8 19.2 14.7V11.8C19.2 7.5 16.1 4 12.2 4Z" fill="#FFFFFF" />
          <circle cx="10.2" cy="11.2" r="1.25" fill="#1C1C28" />
          <circle cx="14.4" cy="11.2" r="1.25" fill="#1C1C28" />
        </svg>
      </span>
    );
  }

  if (key.includes('brave')) {
    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FB542B]/15 border border-[#FB542B]/45" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#FB542B">
          <path d="M12 2L5 5L4 12L7.5 18.5L12 22L16.5 18.5L20 12L19 5L12 2ZM12 18.2L9.2 15.8L10.6 14.3H13.4L14.8 15.8L12 18.2ZM15.5 11.4L12.9 12.2L12 10.2L11.1 12.2L8.5 11.4L7.7 8.4L12 9.4L16.3 8.4L15.5 11.4Z" />
        </svg>
      </span>
    );
  }

  const letters = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold"
      style={{
        background: `color-mix(in srgb, ${color} 18%, var(--surface-2))`,
        border: `1px solid color-mix(in srgb, ${color} 45%, var(--border-color))`,
        color: color === '#cbd5e1' ? 'var(--ink)' : color,
      }}
    >
      {letters}
    </span>
  );
}

export function WalletConnectModal({
  open,
  onClose,
  discoveredWallets,
  connectedAddress,
  connectedWalletName,
  connectedWalletIcon,
  connectedChainId,
  isReadOnlyWatch,
  busy,
  onConnectProvider,
  onWatchAddress,
  onSwitchToBsc97,
  onDisconnect,
}: WalletConnectModalProps) {
  const [watchInput, setWatchInput] = useState<string>('');
  const [watchError, setWatchError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [showSwitchList, setShowSwitchList] = useState<boolean>(false);

  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : 'https://nullcap-livid.vercel.app';

  const detectedIds = new Set(discoveredWallets.map((w) => w.id.toLowerCase()));
  const detectedRdns = new Set(discoveredWallets.map((w) => w.rdns.toLowerCase()));

  const undetectedPopular: PopularWalletMeta[] = POPULAR_BNB_WALLETS.filter(
    (pop) =>
      !detectedIds.has(pop.id.toLowerCase()) &&
      !pop.rdnsHints.some((hint) =>
        Array.from(detectedRdns).some((r) => r.includes(hint))
      )
  );

  const handleCopy = async () => {
    if (!connectedAddress) return;
    try {
      await navigator.clipboard.writeText(connectedAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const submitWatch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = watchInput.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
      setWatchError('Enter a valid 42-character EVM address (0x...)');
      return;
    }
    setWatchError(null);
    onWatchAddress(trimmed);
    setWatchInput('');
    onClose();
  };

  const showingAccountView = Boolean(connectedAddress) && !showSwitchList;
  const isBscTestnet = connectedChainId?.toLowerCase() === '0x61' || connectedChainId === '97';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="wallet-connect-modal"
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="walletModalTitle"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            setShowSwitchList(false);
            onClose();
          }}
        >
          <motion.div
            className="modal-panel !max-w-lg"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Wallet size={16} style={{ color: 'var(--blue-fg)' }} />
                <h2 id="walletModalTitle" className="card-title !m-0 text-lg">
                  {showingAccountView ? 'Connected Wallet' : 'Connect Any EVM Wallet'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close wallet dialog"
                onClick={() => {
                  setShowSwitchList(false);
                  onClose();
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--surface-2)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {showingAccountView && connectedAddress ? (
              <div className="space-y-3.5">
                <div className="brut-soft flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {connectedWalletIcon ? (
                      <img
                        src={connectedWalletIcon}
                        alt={connectedWalletName || 'Wallet'}
                        width={32}
                        height={32}
                        className="h-8 w-8 rounded-lg object-contain"
                      />
                    ) : (
                      <WalletBrandLogo
                        name={connectedWalletName || 'Wallet'}
                        color="#38bdf8"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                        {connectedWalletName || 'Connected Wallet'}
                        <span className={`badge-inline ${isReadOnlyWatch ? 'orange' : 'lime'}`}>
                          {isReadOnlyWatch ? 'READ-ONLY' : isBscTestnet ? 'BSC TESTNET 97' : `CHAIN ${connectedChainId || 'EVM'}`}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-[var(--ink-muted)] truncate mt-0.5">
                        {connectedAddress}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pill shrink-0"
                    style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                    onClick={handleCopy}
                  >
                    {copied ? <Check size={12} style={{ color: 'var(--green-fg)' }} /> : <Copy size={12} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!isReadOnlyWatch && !isBscTestnet && (
                    <button
                      type="button"
                      className="pill pill-blue"
                      disabled={busy}
                      onClick={() => void onSwitchToBsc97()}
                    >
                      <RefreshCw size={12} /> Switch to BNB Testnet (97)
                    </button>
                  )}
                  <button
                    type="button"
                    className="pill"
                    onClick={() => setShowSwitchList(true)}
                  >
                    <Wallet size={12} /> Switch Wallet
                  </button>
                  <button
                    type="button"
                    className="pill pill-pink"
                    onClick={() => {
                      onDisconnect();
                      setShowSwitchList(false);
                      onClose();
                    }}
                  >
                    <LogOut size={12} /> Disconnect
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Supports <strong>EIP-6963</strong> multi-wallet discovery &amp; all BNB Chain wallets — MetaMask, Rabby, OKX, Trust Wallet, Binance Web3, Coinbase, Bitget, Phantom, Brave &amp; more.
                </p>

                {/* Section 1: Installed / Detected Wallets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[0.66rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                      Detected in Your Browser ({discoveredWallets.length})
                    </span>
                    <span className="font-mono text-[0.64rem]" style={{ color: 'var(--green-fg)' }}>
                      EIP-6963 + Injected
                    </span>
                  </div>

                  {discoveredWallets.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {discoveredWallets.map((w) => (
                        <button
                          key={`${w.source}-${w.rdns}-${w.name}`}
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            await onConnectProvider(w);
                            setShowSwitchList(false);
                          }}
                          className="rb-wallet-row detected"
                        >
                          {w.iconDataUrl ? (
                            <img
                              src={w.iconDataUrl}
                              alt={w.name}
                              width={30}
                              height={30}
                              className="h-8 w-8 rounded-lg object-contain shrink-0"
                            />
                          ) : (
                            <WalletBrandLogo id={w.id} name={w.name} color={w.badgeColor} />
                          )}
                          <div className="min-w-0 text-left flex-1">
                            <div className="text-xs font-semibold text-[var(--ink)] truncate">
                              {w.name}
                            </div>
                            <div className="font-mono text-[0.62rem]" style={{ color: 'var(--green-fg)' }}>
                              DETECTED · CONNECT
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="brut-soft text-xs text-[var(--ink-muted)] leading-relaxed">
                      <strong className="text-[var(--ink)]">No browser wallet extension detected yet.</strong>{' '}
                      Install any wallet below, open this link inside your mobile wallet browser, or paste any <code>0x</code> address below for read-only inspection.
                    </div>
                  )}
                </div>

                {/* Section 2: Popular BNB Chain Wallets (Install / Mobile Deep-Link) */}
                {undetectedPopular.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[0.66rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                        {isMobile ? 'Open in Mobile Wallet App' : 'Popular BNB Chain Wallets'}
                      </span>
                      {isMobile && (
                        <span className="inline-flex items-center gap-1 font-mono text-[0.62rem] text-[var(--ink-subtle)]">
                          <Smartphone size={11} /> Deep-Link
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {undetectedPopular.slice(0, 8).map((pop) => (
                        <a
                          key={pop.id}
                          href={isMobile ? pop.mobileDeepLink(currentUrl) : pop.installUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rb-wallet-row"
                        >
                          <WalletBrandLogo id={pop.id} name={pop.name} color={pop.accent} />
                          <div className="min-w-0 text-left flex-1">
                            <div className="text-xs font-semibold text-[var(--ink)] truncate">
                              {pop.name}
                            </div>
                            <div className="font-mono text-[0.6rem] text-[var(--ink-subtle)] inline-flex items-center gap-1">
                              {isMobile ? 'Open App' : 'Install'} <ExternalLink size={9} />
                            </div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section 3: Read-Only Address Watch (Zero Extension Required) */}
                <form
                  onSubmit={submitWatch}
                  className="pt-3 border-t border-[var(--border-color)] space-y-2"
                >
                  <label
                    htmlFor="watchWalletInput"
                    className="flex items-center gap-1.5 font-mono text-[0.66rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]"
                  >
                    <Eye size={12} /> Watch Any 0x Address (Hardware / Cold Wallet Read-Only)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="watchWalletInput"
                      className="input-brut mono text-xs flex-1 min-w-0"
                      placeholder="0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b"
                      value={watchInput}
                      onChange={(e) => {
                        setWatchInput(e.target.value);
                        if (watchError) setWatchError(null);
                      }}
                    />
                    <button
                      type="submit"
                      className="pill"
                      style={{ padding: '6px 12px', fontSize: '0.73rem' }}
                    >
                      Watch
                    </button>
                  </div>
                  {watchError && (
                    <div className="text-xs" style={{ color: 'var(--pink-fg)' }}>
                      {watchError}
                    </div>
                  )}
                </form>

                {/* Safety Footer */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)] text-[0.7rem] text-[var(--ink-subtle)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={13} style={{ color: 'var(--green-fg)' }} />
                    NullCap never asks for your seed phrase or private key.
                  </span>
                  {connectedAddress && (
                    <button
                      type="button"
                      className="link-subtle text-xs"
                      onClick={() => setShowSwitchList(false)}
                    >
                      Back ({shortAddr(connectedAddress)})
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
