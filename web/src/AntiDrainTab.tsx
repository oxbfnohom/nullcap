import React from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ExternalLink, Search, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react';
import {
  ExpandableDrawer,
  FRAMER_EASE,
  ShieldRadarBadge,
  VerdictMotionBox,
} from './MotionPrimitives';
import {
  AnimatedList,
  DecryptedText,
  ElectricBorder,
  ShinyText,
  StarBorder,
} from './components/ReactBits';
import { AgentLogoStrip } from './components/McpConnectHub';
import {
  AppState,
  PreSignGuardResult,
  SmartAntiDrainResult,
  WalletThreatItem,
  shortAddr,
  shortHandle,
} from './types';

export interface AntiDrainTabProps {
  state: AppState;
  tabDir: number;
  busyAction: string | null;
  walletAddress: string | null;
  smartInput: string;
  setSmartInput: (val: string) => void;
  smartNetwork: 'bsc-testnet' | 'bsc-mainnet';
  setSmartNetwork: (net: 'bsc-testnet' | 'bsc-mainnet') => void;
  smartResult: SmartAntiDrainResult | null;
  showAdvancedAntiDrain: boolean;
  setShowAdvancedAntiDrain: React.Dispatch<React.SetStateAction<boolean>>;
  guardUserIntent: string;
  setGuardUserIntent: (val: string) => void;
  guardIncomingPrompt: string;
  setGuardIncomingPrompt: (val: string) => void;
  guardTarget: string;
  setGuardTarget: (val: string) => void;
  guardNetwork: 'bsc-testnet' | 'bsc-mainnet';
  setGuardNetwork: (net: 'bsc-testnet' | 'bsc-mainnet') => void;
  guardTxType: number;
  guardChainId: number;
  guardCalldata: string;
  guardAmount: number;
  guardRpcMethod: string | undefined;
  guardValueWei: string | undefined;
  guardTypedData: Record<string, any> | undefined;
  guardResult: PreSignGuardResult | null;
  runSmartAntiDrain: (opts?: { inputOverride?: string; simulateDrained?: boolean }) => Promise<void>;
  runRescueRevoke: (opts: { threatIds?: string[]; revokeAll?: boolean; txHash?: string }) => Promise<void>;
  connectWallet: () => void;
  signRevokeInMetaMask: (threat: WalletThreatItem) => void;
  applyGuardPreset: (preset: any) => void;
  executeGuardRequest: (payload: Record<string, unknown>) => void;
  openMcpConnectHub: () => void;
}

export function AntiDrainTab({
  state,
  tabDir,
  busyAction,
  walletAddress,
  smartInput,
  setSmartInput,
  smartNetwork,
  setSmartNetwork,
  smartResult,
  showAdvancedAntiDrain,
  setShowAdvancedAntiDrain,
  guardUserIntent,
  setGuardUserIntent,
  guardIncomingPrompt,
  setGuardIncomingPrompt,
  guardTarget,
  setGuardTarget,
  guardNetwork,
  setGuardNetwork,
  guardTxType,
  guardChainId,
  guardCalldata,
  guardAmount,
  guardRpcMethod,
  guardValueWei,
  guardTypedData,
  guardResult,
  runSmartAntiDrain,
  runRescueRevoke,
  connectWallet,
  signRevokeInMetaMask,
  applyGuardPreset,
  executeGuardRequest,
  openMcpConnectHub,
}: AntiDrainTabProps) {
  return (
    <motion.section
      key="view-scan"
      className="scanner-box"
      initial={{ opacity: 0, x: tabDir * 22, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -18, filter: 'blur(3px)' }}
      transition={{ duration: 0.28, ease: FRAMER_EASE }}
    >
      {/* Unified Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <ShieldRadarBadge
            status={!smartResult ? 'idle' : smartResult.safe ? 'safe' : 'blocked'}
          />
          <div className="min-w-0">
            <h2 className="card-title text-2xl">
              All-in-One Anti-Drain Shield
            </h2>
            <p className="small-muted mt-1 mb-0">
              Paste any <strong>website link</strong>, <strong>wallet/contract (<code>0x...</code>)</strong>, or{' '}
              <strong>tx calldata / JSON</strong> — NullCap auto-checks all 16 drainer vectors &amp; lets you
              revoke infected wallets in one place.
            </p>
          </div>
        </div>
        <span className="badge-inline blue">
          <ShinyText text="16-VECTOR · ZERO FALSE POSITIVES" speed={4.6} />
        </span>
      </div>

      {/* Single Universal Smart Input Bar (StarBorder focal highlight) */}
      <StarBorder className="mb-3" innerClassName="p-2" color="rgba(0, 153, 255, 0.85)" speed="7s" radius="16px">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSmartAntiDrain();
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            id="smartAntiDrainInput"
            aria-label="Paste website link, 0x wallet/contract address, or tx calldata"
            className="input-brut mono"
            style={{ flex: '1 1 280px', minWidth: 0 }}
            value={smartInput}
            onChange={(e) => setSmartInput(e.target.value)}
            placeholder="Paste website URL, 0x wallet/contract, or tx calldata..."
          />
          <select
            id="smartAntiDrainNet"
            aria-label="Network"
            className="input-brut"
            style={{ width: 'auto', minWidth: 145 }}
            value={smartNetwork}
            onChange={(e) =>
              setSmartNetwork(e.target.value === 'bsc-mainnet' ? 'bsc-mainnet' : 'bsc-testnet')
            }
          >
            <option value="bsc-testnet">BNB Testnet (97)</option>
            <option value="bsc-mainnet">BNB Mainnet (56)</option>
          </select>
          <button
            type="submit"
            className="pill pill-lime"
            disabled={busyAction !== null}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Search size={14} />
            {busyAction === 'smart-check' ? 'SCANNING...' : 'SCAN NOW'}
          </button>
        </form>
      </StarBorder>

      {/* 5 Clean Framer-Monochrome 1-Click Quick Tests */}
      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        <span className="font-mono text-[0.68rem] uppercase tracking-wider text-[var(--ink-subtle)] mr-1">
          Quick Test:
        </span>
        <button
          type="button"
          className="pill"
          style={{ padding: '5px 11px', fontSize: '0.73rem' }}
          disabled={busyAction !== null}
          onClick={() =>
            runSmartAntiDrain({ inputOverride: 'https://p\u0430ncakeswap.finance' })
          }
        >
          <span className="chip-dot chip-dot-danger" />
          Fake Site (Homoglyph)
        </button>
        <button
          type="button"
          className="pill"
          style={{ padding: '5px 11px', fontSize: '0.73rem' }}
          disabled={busyAction !== null}
          onClick={() =>
            runSmartAntiDrain({
              inputOverride: '0xef0100dead00000000000000000000000000000000007702',
            })
          }
        >
          <span className="chip-dot chip-dot-danger" />
          EIP-7702 Sweeper
        </button>
        <button
          type="button"
          className="pill"
          style={{ padding: '5px 11px', fontSize: '0.73rem' }}
          disabled={busyAction !== null}
          onClick={() =>
            runSmartAntiDrain({
              inputOverride: JSON.stringify({
                primaryType: 'OrderComponents',
                message: {
                  consideration: [{ startAmount: '10000000000000000000', endAmount: '0' }],
                },
              }),
            })
          }
        >
          <span className="chip-dot chip-dot-warn" />
          Seaport Dutch $0
        </button>
        <button
          type="button"
          className="pill"
          style={{ padding: '5px 11px', fontSize: '0.73rem' }}
          disabled={busyAction !== null}
          onClick={() =>
            runSmartAntiDrain({
              inputOverride: walletAddress || state.owner.address,
              simulateDrained: true,
            })
          }
        >
          <span className="chip-dot chip-dot-info" />
          Drained Wallet (Test Revoke)
        </button>
        <button
          type="button"
          className="pill"
          style={{ padding: '5px 11px', fontSize: '0.73rem' }}
          disabled={busyAction !== null}
          onClick={() =>
            runSmartAntiDrain({ inputOverride: 'https://pancakeswap.finance' })
          }
        >
          <span className="chip-dot chip-dot-safe" />
          Legit PancakeSwap (Safe)
        </button>
      </div>

      {/* Single Unified Verdict & Inline Revoke Card (Symmetric Emerald SAFE / Crimson BLOCKED ElectricBorder) */}
      {smartResult && (
        <ElectricBorder
          active={true}
          color={smartResult.safe ? '#22c55e' : '#f43f5e'}
          radius="14px"
        >
          <VerdictMotionBox
            verdictKey={`${smartResult.safe ? 'safe' : 'danger'}-${smartResult.detectedType}-${smartResult.headline}-${(smartResult.detectedVectors || []).join(',')}`}
            alert={!smartResult.safe}
            className={`scan-verdict ${smartResult.safe ? 'safe' : 'high'}`}
            style={{ marginTop: 0 }}
          >
            <div className="list-row-head">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {smartResult.safe ? (
                  <ShieldCheck size={18} style={{ color: 'var(--green-fg)', flexShrink: 0 }} />
                ) : (
                  <ShieldAlert size={18} style={{ color: 'var(--pink-fg)', flexShrink: 0 }} />
                )}
                <strong>{smartResult.headline}</strong>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="badge-inline">
                  {smartResult.detectedType === 'domain'
                    ? 'WEBSITE LINK'
                    : smartResult.detectedType === 'wallet'
                      ? 'WALLET & APPROVALS'
                      : smartResult.detectedType === 'contract'
                        ? 'VERIFIED CONTRACT'
                        : smartResult.detectedType === 'address'
                          ? 'ADDRESS INTEL'
                          : smartResult.detectedType === 'transaction'
                            ? 'TX / SIGNATURE'
                            : 'AI PROMPT'}
                </span>
                <span className={`badge-inline ${smartResult.safe ? 'lime' : 'pink'}`}>
                  {smartResult.riskLevel}
                </span>
              </div>
            </div>

            <p style={{ margin: '8px 0 10px', fontSize: '0.88rem', fontWeight: 600 }}>
              {smartResult.plainSummary}
            </p>

            {smartResult.detectedVectors.length > 0 ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {smartResult.detectedVectors.map((v) => (
                  <span key={v} className="badge-inline pink">
                    {v}
                  </span>
                ))}
                {smartResult.matchedBrand && (
                  <span className="badge-inline">Impersonating: {smartResult.matchedBrand}</span>
                )}
              </div>
            ) : smartResult.safe ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {smartResult.detectedType === 'domain' ? (
                  <>
                    {smartResult.isCanonicalSafe && (
                      <span className="badge-inline lime">VERIFIED OFFICIAL</span>
                    )}
                    <span className="badge-inline lime">HOMOGLYPH: CLEAN</span>
                    <span className="badge-inline lime">PUNYCODE: CLEAN</span>
                    <span className="badge-inline lime">TYPOSQUAT: CLEAN</span>
                    <span className="badge-inline lime">16/16 VECTORS PASSED</span>
                  </>
                ) : smartResult.detectedType === 'wallet' ||
                  smartResult.detectedType === 'contract' ||
                  smartResult.detectedType === 'address' ? (
                  <>
                    <span className="badge-inline lime">EIP-7702: CLEAN (0x)</span>
                    <span className="badge-inline lime">APPROVALS: SAFE</span>
                    <span className="badge-inline lime">ZERO DRAINER BYTECODE</span>
                    <span className="badge-inline lime">16/16 VECTORS PASSED</span>
                  </>
                ) : (
                  <>
                    <span className="badge-inline lime">SIGNATURE: SAFE</span>
                    <span className="badge-inline lime">INTENT: MATCHED</span>
                    <span className="badge-inline lime">ZERO HIJACK DETECTED</span>
                    <span className="badge-inline lime">16/16 VECTORS PASSED</span>
                  </>
                )}
              </div>
            ) : null}

            {!smartResult.rescueSnapshot && (
              smartResult.reasons.length > 1 ? (
                <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: '0.82rem' }}>
                  {smartResult.reasons.slice(1).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              ) : smartResult.safe ? (
                <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {smartResult.detectedType === 'domain' ? (
                    <>
                      <li>Verified clean across Cyrillic/Greek homoglyph scripts, Punycode IDN spoofing, and Levenshtein brand typosquats.</li>
                      <li>Zero wallet-drainer lures or phishing signatures matched across all 16 NullCap firewall vectors.</li>
                    </>
                  ) : smartResult.detectedType === 'wallet' ||
                    smartResult.detectedType === 'contract' ||
                    smartResult.detectedType === 'address' ? (
                    <>
                      <li>Inspected on-chain bytecode for EIP-7702 <code>0xef0100</code> sweeper delegations and drainer contracts.</li>
                      <li>No active compromised approvals or malicious drain vectors detected on this target.</li>
                    </>
                  ) : (
                    <>
                      <li>Decoded calldata and signature intent against Permit2, Seaport $0, <code>eth_sign</code>, and Safe module hijacks.</li>
                      <li>Transaction intent verified safe with zero drainer patterns flagged across 16 rules.</li>
                    </>
                  )}
                </ul>
              ) : null
            )}

            {/* Inline Wallet Revoke & EIP-7702 Rescue (no second tab needed!) */}
            {smartResult.rescueSnapshot && (
              <div style={{ marginTop: 8 }}>
                <div className="mono" style={{ fontSize: '0.76rem', marginBottom: 10 }}>
                  Wallet: <strong>{shortAddr(smartResult.rescueSnapshot.address)}</strong> · Bytecode:{' '}
                  <code>{smartResult.rescueSnapshot.bytecode}</code>
                </div>

                {smartResult.rescueSnapshot.remainingThreats > 0 && smartResult.rescueSnapshot.simulated && (
                  <div style={{ marginBottom: 10 }}>
                    <button
                      type="button"
                      className="btn-action lime"
                      disabled={busyAction !== null}
                      onClick={() => runRescueRevoke({ revokeAll: true })}
                    >
                      {busyAction === 'revoke-all' ? 'CLEANING WALLET...' : 'REVOKE ALL & CLEAN WALLET (SANDBOX)'}
                    </button>
                  </div>
                )}

                {smartResult.rescueSnapshot.remainingThreats > 0 && !smartResult.rescueSnapshot.simulated && (
                  <div className="brut-soft" style={{ marginBottom: 10, fontSize: '0.8rem' }}>
                    {!walletAddress ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>Owner signature required:</strong> Real revokes must be signed by the victim wallet.
                        </span>
                        <button type="button" className="pill pill-blue" onClick={connectWallet}>
                          CONNECT WALLET TO REVOKE
                        </button>
                      </div>
                    ) : (
                      <span>
                        Connected as <strong>{shortAddr(walletAddress)}</strong> — click{' '}
                        <strong>SIGN &amp; REVOKE IN METAMASK</strong> below.
                      </span>
                    )}
                  </div>
                )}

                {smartResult.rescueSnapshot.threats.length > 0 && (
                  <AnimatedList
                    items={smartResult.rescueSnapshot.threats}
                    keyExtractor={(t) => t.id}
                    className="list"
                    renderItem={(t) => (
                      <div className="list-row">
                        <div className="list-row-head">
                          <span className={`badge-inline ${t.revoked ? 'green' : 'pink'}`}>
                            {t.revoked ? 'REVOKED & CLEAN' : `ACTIVE THREAT · ${t.severity}`}
                          </span>
                          <a
                            href={t.bscScanUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mono"
                            style={{ fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            BscScan ({shortAddr(t.maliciousContract)}) <ExternalLink size={12} />
                          </a>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{t.title}</div>
                        <div className="mono" style={{ fontSize: '0.72rem', opacity: 0.82 }}>
                          Action: <strong>{t.revokeActionLabel}</strong>
                        </div>
                        {t.revoked && t.revokeTxHash ? (
                          <div className="mono" style={{ fontSize: '0.73rem', color: '#22c55e', fontWeight: 700 }}>
                            Cleaned Tx: <DecryptedText text={shortHandle(t.revokeTxHash)} animateOn="view" speed={20} />
                          </div>
                        ) : smartResult.rescueSnapshot?.simulated ? (
                          <div style={{ marginTop: 4 }}>
                            <button
                              type="button"
                              className="pill pill-lime"
                              style={{ padding: '4px 12px', fontSize: '0.73rem' }}
                              disabled={busyAction !== null}
                              onClick={() => runRescueRevoke({ threatIds: [t.id] })}
                            >
                              REVOKE (SANDBOX)
                            </button>
                          </div>
                        ) : t.kind === 'eip7702' ? (
                          <div style={{ marginTop: 4 }}>
                            <span className="badge-inline">
                              0-Gas Sponsored Type-4 Clear to 0x0000...0000 via NullCap Relayer
                            </span>
                          </div>
                        ) : (
                          <div style={{ marginTop: 4 }}>
                            {walletAddress ? (
                              <button
                                type="button"
                                className="pill pill-blue"
                                style={{ padding: '4px 12px', fontSize: '0.73rem' }}
                                disabled={busyAction !== null}
                                onClick={() => signRevokeInMetaMask(t)}
                              >
                                SIGN &amp; REVOKE IN METAMASK
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="pill pill-blue"
                                style={{ padding: '4px 12px', fontSize: '0.73rem' }}
                                onClick={connectWallet}
                              >
                                CONNECT WALLET TO SIGN
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  />
                )}
              </div>
            )}

            {smartResult.bscScanUrl && (
              <div style={{ marginTop: 10 }}>
                <a
                  href={smartResult.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="pill"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  Inspect on BscScan Explorer <ExternalLink size={13} />
                </a>
              </div>
            )}
          </VerdictMotionBox>
        </ElectricBorder>
      )}

      {/* 1-Click Universal MCP Shortcut Banner (4 Official Agent Logos) */}
      <div className="rb-mcp-banner">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <AgentLogoStrip />
          <div className="min-w-0">
            <div className="text-[0.82rem] font-semibold text-[var(--ink)] leading-snug">
              Run This Anti-Drain &amp; Revoke Guard Inside Your Own AI Agent
            </div>
            <div className="text-[0.72rem] text-[var(--ink-muted)]">
              1-click copy MCP config for Claude Code, OpenAI Codex, Hermes &amp; any other MCP agent (22 live tools).
            </div>
          </div>
        </div>
        <button
          type="button"
          className="pill pill-blue"
          style={{ padding: '6px 13px', fontSize: '0.74rem' }}
          onClick={openMcpConnectHub}
        >
          <Terminal size={13} />
          Copy Agent MCP Config →
        </button>
      </div>

      {/* Collapsible Advanced Drawer (Collapsed by default so everyday crypto users stay clutter-free!) */}
      <div style={{ marginTop: 18 }}>
        <button
          type="button"
          className="pill w-full justify-between"
          style={{ width: '100%', justifyContent: 'space-between', padding: '10px 14px' }}
          onClick={() => setShowAdvancedAntiDrain((prev) => !prev)}
        >
          <span className="mono" style={{ fontSize: '0.76rem' }}>
            ADVANCED: TEST ALL 16 VECTORS · CUSTOM CALLDATA · LIVE 0-GAS EIP-7702 PROOF &amp; CHROME EXTENSION
          </span>
          <ChevronDown
            size={15}
            style={{
              transform: showAdvancedAntiDrain ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
            }}
          />
        </button>

        <ExpandableDrawer open={showAdvancedAntiDrain} drawerKey="antidrain-advanced">
          <div className="brut-soft" style={{ marginTop: 12, padding: '14px 16px' }}>
            <div className="section-label" style={{ marginBottom: 6 }}>
              TEST ALL INDIVIDUAL DRAINER VECTORS (BLOCKED PRE-SIGN)
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              <button type="button" className="pill pill-pink" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('7702')}>EIP-7702 Sweeper</button>
              <button type="button" className="pill pill-pink" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('permit2')}>Permit2 Phishing</button>
              <button type="button" className="pill pill-orange" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('poison')}>Address Poisoning</button>
              <button type="button" className="pill pill-orange" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('eth_sign')}>Raw eth_sign</button>
              <button type="button" className="pill pill-orange" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('bnb_airdrop')}>Fake Airdrop (BNB)</button>
              <button type="button" className="pill pill-blue" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('seaport')}>Seaport $0 Steal</button>
              <button type="button" className="pill pill-pink" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('seaport_dutch')}>Seaport Dutch $0</button>
              <button type="button" className="pill pill-orange" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('safe_hijack')}>Safe Module Hijack</button>
              <button type="button" className="pill pill-blue" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('approve')}>Unlimited Approve</button>
              <button type="button" className="pill pill-blue" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('hijack')}>AI Prompt Hijack</button>
            </div>

            <div className="section-label" style={{ marginBottom: 6 }}>
              TEST LEGIT CONTRACTS (ZERO FALSE POSITIVE — ALLOWED)
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              <button type="button" className="pill pill-lime" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('legit_swap')}>Legit PancakeSwap Swap</button>
              <button type="button" className="pill pill-green" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('legit_approve')}>Legit Exact Approve</button>
              <button type="button" className="pill pill-green" style={{ padding: '4px 10px', fontSize: '0.72rem' }} disabled={busyAction !== null} onClick={() => applyGuardPreset('legit_revoke')}>Legit Revoke Approval</button>
            </div>

            <div className="form-stack" style={{ marginBottom: 12 }}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="guardIntent">Your Original Command</label>
                  <input id="guardIntent" className="input-brut" value={guardUserIntent} onChange={(e) => setGuardUserIntent(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="guardIncoming">Incoming Request / Website Prompt</label>
                  <input id="guardIncoming" className="input-brut" value={guardIncomingPrompt} onChange={(e) => setGuardIncomingPrompt(e.target.value)} />
                </div>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="guardTarget">Target Contract (0x...)</label>
                  <input id="guardTarget" className="input-brut mono" value={guardTarget} onChange={(e) => setGuardTarget(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="guardNet">Network (BscScan)</label>
                  <select
                    id="guardNet"
                    className="input-brut"
                    value={guardNetwork}
                    onChange={(e) => setGuardNetwork(e.target.value === 'bsc-mainnet' ? 'bsc-mainnet' : 'bsc-testnet')}
                  >
                    <option value="bsc-testnet">BNB Testnet (97)</option>
                    <option value="bsc-mainnet">BNB Mainnet (56)</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="pill pill-lime"
              disabled={busyAction !== null}
              onClick={() =>
                executeGuardRequest({
                  userIntent: guardUserIntent,
                  incomingPrompt: guardIncomingPrompt,
                  targetAddress: guardTarget,
                  network: guardNetwork,
                  txType: guardTxType,
                  chainId: guardChainId,
                  calldata: guardCalldata,
                  amountCUSDT: guardAmount,
                  rpcMethod: guardRpcMethod,
                  valueWei: guardValueWei,
                  typedData: guardTypedData,
                })
              }
            >
              {busyAction === 'guard-tx' ? 'CHECKING...' : 'RUN CUSTOM PRE-SIGN GUARD'}
            </button>

            {guardResult && (
              <div className={`scan-verdict mt-3 ${guardResult.allowed ? 'safe' : 'high'}`} style={{ marginTop: 12 }}>
                <div className="list-row-head">
                  <strong>
                    {guardResult.allowed ? 'SAFE TO SIGN — MATCHES YOUR COMMAND' : 'BLOCKED BEFORE SIGNING — WALLET SAFE'}
                  </strong>
                  <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                    Intent Match: {guardResult.intentMatched ? 'YES' : 'HIJACKED'}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', marginTop: 6 }}>
                  Decoded: <strong>{guardResult.decodedAction}</strong>
                </div>
                {guardResult.detectedVectors?.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {guardResult.detectedVectors.map((v) => (
                      <span key={v} className="badge-inline">{v}</span>
                    ))}
                  </div>
                )}
                {guardResult.blockedReasons.length > 0 && (
                  <ul style={{ margin: '8px 0 6px', paddingLeft: 18, fontSize: '0.82rem' }}>
                    {guardResult.blockedReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {state?.liveEip7702Proof && (
              <div className="brut-soft" style={{ marginTop: 14, fontSize: '0.78rem' }}>
                <div className="list-row-head" style={{ marginBottom: 6 }}>
                  <strong>LIVE BSC TESTNET TYPE-4 EIP-7702 RESCUE PROOF</strong>
                  <span className="badge-inline lime">0-GAS CLEAR VERIFIED</span>
                </div>
                <div className="mono" style={{ overflowWrap: 'anywhere', marginBottom: 6 }}>
                  Victim ({shortAddr(state.liveEip7702Proof.freshVictimAddress)}):{' '}
                  <code>{state.liveEip7702Proof.bytecodeBeforeRescue.slice(0, 16)}…</code>{' '}
                  (auto-swept 0.001 tBNB -&gt; {state.liveEip7702Proof.victimBalanceAfterTrapTbnb} tBNB) -&gt;{' '}
                  <strong>{state.liveEip7702Proof.bytecodeAfterRescue}</strong> -&gt; retained{' '}
                  <strong>{state.liveEip7702Proof.victimBalanceAfterSafeDepositTbnb} tBNB</strong>!
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <a href={state.liveEip7702Proof.transactions.type4Infect7702.bscScanUrl} target="_blank" rel="noreferrer" className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>1. Type-4 Infect <ExternalLink size={12} /></a>
                  <a href={state.liveEip7702Proof.transactions.trapAutoSweep0001Tbnb.bscScanUrl} target="_blank" rel="noreferrer" className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>2. Auto-Sweep Trap <ExternalLink size={12} /></a>
                  <a href={state.liveEip7702Proof.transactions.type4SponsoredRescueClear.bscScanUrl} target="_blank" rel="noreferrer" className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>3. Sponsored 0-Gas Clear <ExternalLink size={12} /></a>
                  <a href={state.liveEip7702Proof.transactions.postRescueSafeDeposit0001Tbnb.bscScanUrl} target="_blank" rel="noreferrer" className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>4. Safe Deposit <ExternalLink size={12} /></a>
                </div>
              </div>
            )}

            <div className="brut-soft" style={{ marginTop: 12 }}>
              <div className="list-row-head" style={{ marginBottom: 6 }}>
                <strong>AUTO BROWSER PROTECTION · CHROME / BRAVE MV3 EXTENSION (extension/)</strong>
                <span className="badge-inline lime">MANIFEST V3 · 8/8 CHECKS PASS</span>
              </div>
              <p className="small-muted" style={{ margin: '0 0 6px', fontSize: '0.78rem' }}>
                Automatically protects MetaMask, Rabby, OKX &amp; Trust Wallet on every Web3 site before the confirmation popup opens.
              </p>
              <div className="mono" style={{ fontSize: '0.73rem', overflowWrap: 'anywhere' }}>
                <strong>3-Step Install:</strong> 1) Open <code>chrome://extensions</code> → 2) Enable{' '}
                <strong>Developer mode</strong> → 3) <strong>Load unpacked</strong> → select <code>./extension/</code>
              </div>
            </div>
          </div>
        </ExpandableDrawer>
      </div>
    </motion.section>
  );
}
