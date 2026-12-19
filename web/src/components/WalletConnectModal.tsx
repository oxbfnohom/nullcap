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

function WalletInitialBadge({ name, color }: { name: string; color: string }) {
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
                      <WalletInitialBadge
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
                            <WalletInitialBadge name={w.name} color={w.badgeColor} />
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
                          <WalletInitialBadge name={pop.name} color={pop.accent} />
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
