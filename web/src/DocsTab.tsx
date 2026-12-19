import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  EyeOff,
  HelpCircle,
  Layers,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { FRAMER_EASE, SlidingTab, SpotlightCard } from './MotionPrimitives';
import { TabId } from './types';

export interface DocsTabProps {
  apiBase: string;
  tabDir: number;
  onNavigateTab: (target: TabId, sub?: { finance?: 'card' | 'payroll'; stealth?: 'traps' | 'markets' | 'anomapay' }) => void;
  onOpenSimpleMode: () => void;
}

const VERIFIED_CONTRACTS = [
  {
    name: 'NullCapVault (ERC-7984 cUSDT)',
    role: 'Encrypted AI Cards, Velocity Cap, Batch Payroll, Sealed-Bid Auction & FHE.allow',
    address: '0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe',
    sourcify: 'https://repo.sourcify.dev/97/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe',
  },
  {
    name: 'NullCapDarkPool',
    role: 'Homomorphic FHE.le(ask, bid) Midpoint Matching & Blind FHE.ge Solvency',
    address: '0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0',
    sourcify: 'https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0',
  },
  {
    name: 'NullCapAegis',
    role: 'FHE Honeypot Tripwire, Blind Performance AI Escrow & Confidential Syndicate',
    address: '0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca',
    sourcify: 'https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca',
  },
  {
    name: 'MockUSDT (6-dec ERC-20)',
    role: 'Testnet underlying token wrapped 1:1 into encrypted cUSDT',
    address: '0xE173004B83FC165f2623373A64b33832956a6506',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0xE173004B83FC165f2623373A64b33832956a6506',
    sourcify: 'https://repo.sourcify.dev/97/0xE173004B83FC165f2623373A64b33832956a6506',
  },
  {
    name: 'Zama FHEVM Coprocessor (Protocol 10001)',
    role: 'Official Zama BNB Chain Testnet Executor · ACL 0x9Adac8... · KMS 0x1F7CAD...',
    address: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08',
    sourcify: null,
  },
  {
    name: 'AnomaPay ProtocolAdapter',
    role: 'Official Anoma Resource Machine (ARM) BSC adapter bound via @anomaorg/anoma-app-sdk',
    address: '0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68',
    chain: 'BSC Mainnet (56)',
    bscScan: 'https://bscscan.com/address/0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68',
    sourcify: null,
  },
];

const GLOSSARY_ITEMS = [
  {
    term: 'Zama FHE (cUSDT)',
    plain: 'Encrypted USDT that smart contracts can check and calculate while locked — like a safe you can verify without opening the door.',
  },
  {
    term: 'Nym 5-Hop Mixnet',
    plain: 'Sends your wallet & AI traffic through 5 encrypted relays so websites and RPC servers never see your real home IP address.',
  },
  {
    term: 'EIP-7702 Drainer',
    plain: 'A modern scam signature that hijacks your wallet address and auto-steals every BNB/token deposited later. NullCap blocks it and clears it for $0 gas.',
  },
  {
    term: 'AnomaPay PayAddress',
    plain: 'A 135-byte private receiving address that hides sender, receiver, amount, and transaction history (0/5 details leaked on BscScan).',
  },
  {
    term: 'MCP (Model Context Protocol)',
    plain: 'A universal plug-in standard so your own AI agent (Claude Code, OpenAI Codex, Hermes, Cursor) can call NullCap directly to block scams.',
  },
  {
    term: 'Sandbox vs Live Chain 97',
    plain: 'Quick demo buttons respond instantly using a local mirror; Live Chain 97 / KMS / Nym buttons and all 30 BscScan links run on real BNB Testnet.',
  },
];

const MCP_GROUPS = [
  {
    title: 'Anti-Drain & Wallet Rescue (6 Tools)',
    tools: [
      'nullcap_smart_antidrain — 1-call universal scan (URL, wallet, tx) + auto-revoke prep',
      'nullcap_check_domain — Cyrillic homoglyph, Punycode & typosquat detector',
      'nullcap_guard_tx — 16-vector pre-sign firewall (Seaport $0, Permit2, DAI, Safe)',
      'nullcap_scan_eip7702 — Live bytecode check for 0xef0100 sweeper delegations',
      'nullcap_rescue_revoke — Prepare ERC-20/NFT revokes & 0-gas Type-4 clear',
      'nullcap_shadow_simulate — Live BSC eth_getCode + eth_call dry-run over Nym',
    ],
  },
  {
    title: 'Confidential Finance & AI Cards (7 Tools)',
    tools: [
      'nullcap_get_status — Read active cards, encrypted handles & Nym exit status',
      'nullcap_agent_command — Natural-language safe AI payment with PII scrubbing',
      'nullcap_pay_x402 — Confidential HTTP 402 payment inside encrypted FHE limits',
      'nullcap_batch_payroll — Atomic private multi-recipient payroll (per-user ACL)',
      'nullcap_sealed_bid — Anti-MEV sealed-bid auction via FHE.gt + eaddress',
      'nullcap_private_invoice — Create/pay QR private payment links',
      'nullcap_compliance_disclose — Scoped FHE.allow receipt viewing key for auditor',
    ],
  },
  {
    title: 'Nym Mixnet & On-Chain Proofs (4 Tools)',
    tools: [
      'nullcap_live_kms_decrypt — Real Zama Gateway 10901 KMS decryption proof',
      'nullcap_probe_nym_rpc — Live BSC Testnet JSON-RPC probe via 5-hop Nym',
      'nullcap_export_evidence — Download verifiable audit & privacy evidence JSON',
      'nullcap_anomapay_payaddress — Generate 135B CRC32 PayAddress & Rust-WASM ARM proof',
    ],
  },
  {
    title: 'Stealth Lab · Dark-Pool · Aegis (5 Tools)',
    tools: [
      'nullcap_phantom_chaff — Constant-gas FHE enc(0) decoy burst (0-gas timing diff)',
      'nullcap_blind_solvency — Prove balance >= threshold via FHE.ge without revealing total',
      'nullcap_stealth_shield — Duress Mirage Mode & Encrypted Dead-Man Switch',
      'nullcap_darkpool_intent — Zero-leakage FHE.le midpoint OTC matching + nullifiers',
      'nullcap_aegis_suite — Honeypot Tripwire quarantine, Blind AI Escrow & Syndicate',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Do I need MetaMask or real money to try NullCap?',
    a: 'No! You can explore SIMPLE MODE, test the 16-Vector Anti-Drain Shield, inspect encrypted vs decrypted states, and verify all 30 live BSC Testnet BscScan proofs without connecting a wallet or spending real funds. Connect MetaMask only when you want to sign real testnet transactions or revokes.',
  },
  {
    q: 'Does NullCap ever ask for my seed phrase or main wallet private key?',
    a: 'Never. NullCap never asks for your seed phrase or master wallet private key. AI agents only use disposable, spending-capped virtual cards — even if an AI gets prompt-injected, your main wallet stays untouched.',
  },
  {
    q: 'What if my wallet is already infected by an EIP-7702 sweeper and has 0 BNB for gas?',
    a: 'Normally, sending BNB to pay revoke gas gets stolen instantly by the sweeper. NullCap uses a Sponsored Type-4 (0x04) Rescue Relayer: you sign an authorization clearing delegation back to 0x0000...0000, and the sponsor pays the gas so your wallet is cleaned at 0 gas cost to you.',
  },
  {
    q: 'How do I protect MetaMask, Rabby, or OKX Wallet automatically on every website?',
    a: 'Load the included Manifest V3 browser extension from ./extension/ in Chrome, Brave, or Edge (chrome://extensions → Developer mode → Load unpacked). It scans websites and intercepts dangerous wallet pop-ups before you sign.',
  },
];

export function DocsTab({ apiBase, tabDir, onNavigateTab, onOpenSimpleMode }: DocsTabProps) {
  const [docsView, setDocsView] = useState<'beginner' | 'technical'>('beginner');
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const handleCopy = async (addr: string) => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedAddr(addr);
      window.setTimeout(() => setCopiedAddr((prev) => (prev === addr ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <motion.section
      key="view-docs"
      initial={{ opacity: 0, x: tabDir * 22, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -18, filter: 'blur(3px)' }}
      transition={{ duration: 0.28, ease: FRAMER_EASE }}
      className="space-y-5"
    >
      {/* Header + Sub-Tab Switcher */}
      <div className="brut">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="section-label">IN-APP DOCUMENTATION &amp; NEW USER GUIDE</div>
            <h2 className="card-title text-2xl !mb-1">
              How NullCap Works — From Beginner to Judge
            </h2>
            <p className="small-muted m-0 max-w-2xl text-sm">
              New to crypto privacy? Start with the <strong>Beginner Guide</strong> (plain English, zero jargon).
              Building an integration or auditing contracts? Switch to <strong>Developer &amp; Hackathon Docs</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href="https://github.com/oxbfnohom/nullcap"
              target="_blank"
              rel="noreferrer"
              className="pill"
              style={{ textDecoration: 'none', padding: '5px 11px', fontSize: '0.73rem' }}
            >
              GitHub Repo <ExternalLink size={12} />
            </a>
            <a
              href="https://render.com/deploy?repo=https://github.com/oxbfnohom/nullcap"
              target="_blank"
              rel="noreferrer"
              className="pill pill-blue"
              style={{ textDecoration: 'none', padding: '5px 11px', fontSize: '0.73rem' }}
            >
              Deploy Backend (Render) <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--surface-2)] p-1.5">
          <SlidingTab
            active={docsView === 'beginner'}
            layoutGroup="nullcap-docs-subtab"
            className="pill !border-0 !bg-transparent"
            bgClassName="sliding-subtab-bg"
            onClick={() => setDocsView('beginner')}
          >
            <BookOpen size={13} />
            1. Beginner Guide (Start Here)
          </SlidingTab>
          <SlidingTab
            active={docsView === 'technical'}
            layoutGroup="nullcap-docs-subtab"
            className="pill !border-0 !bg-transparent"
            bgClassName="sliding-subtab-bg"
            onClick={() => setDocsView('technical')}
          >
            <Code2 size={13} />
            2. Architecture, Contracts &amp; 22-Tool MCP Docs
          </SlidingTab>
        </div>
      </div>

      {/* VIEW 1: BEGINNER / NEW USER GUIDE */}
      {docsView === 'beginner' && (
        <motion.div
          key="docs-beginner"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: FRAMER_EASE }}
          className="space-y-5"
        >
          {/* 15-Second Plain-English Explainer */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SpotlightCard className="brut space-y-2.5" delay={0.03}>
              <div className="flex items-center gap-2.5">
                <span className="rb-agent-icon !w-9 !h-9">
                  <CreditCard size={17} style={{ color: 'var(--blue-fg)' }} />
                </span>
                <div>
                  <div className="font-mono text-[0.64rem] uppercase tracking-wider text-[var(--ink-subtle)]">
                    1 · SAFE SPENDING
                  </div>
                  <strong className="text-sm text-[var(--ink)]">Prepaid AI Card + Secret PIN</strong>
                </div>
              </div>
              <p className="small-muted m-0 text-xs leading-relaxed">
                Instead of giving an AI bot your real wallet, give it a virtual card with an <strong>invisible spending cap</strong>.
                If a hacker tricks your bot into paying $50, NullCap blocks it silently — <strong>$0 leaves your vault</strong>.
              </p>
            </SpotlightCard>

            <SpotlightCard className="brut space-y-2.5" delay={0.06}>
              <div className="flex items-center gap-2.5">
                <span className="rb-agent-icon !w-9 !h-9">
                  <ShieldCheck size={17} style={{ color: 'var(--green-fg)' }} />
                </span>
                <div>
                  <div className="font-mono text-[0.64rem] uppercase tracking-wider text-[var(--ink-subtle)]">
                    2 · ANTI-SCAM BODYGUARD
                  </div>
                  <strong className="text-sm text-[var(--ink)]">Check Links &amp; Rescue Wallets</strong>
                </div>
              </div>
              <p className="small-muted m-0 text-xs leading-relaxed">
                Before connecting your wallet to any crypto site, paste the URL or address into <strong>ANTI-DRAIN</strong>.
                It catches fake lookalike domains, wallet drainers, and helps revoke compromised approvals.
              </p>
            </SpotlightCard>

            <SpotlightCard className="brut space-y-2.5" delay={0.09}>
              <div className="flex items-center gap-2.5">
                <span className="rb-agent-icon !w-9 !h-9">
                  <EyeOff size={17} style={{ color: 'var(--orange-fg)' }} />
                </span>
                <div>
                  <div className="font-mono text-[0.64rem] uppercase tracking-wider text-[var(--ink-subtle)]">
                    3 · INVISIBLE TUNNEL
                  </div>
                  <strong className="text-sm text-[var(--ink)]">Hide Your IP &amp; Balances</strong>
                </div>
              </div>
              <p className="small-muted m-0 text-xs leading-relaxed">
                Normal crypto apps leak your IP address, email, and balance to strangers on BscScan.
                NullCap routes traffic through <strong>5-hop Nym relays</strong> and encrypts amounts so outsiders see zero.
              </p>
            </SpotlightCard>
          </div>

          {/* 4-Step Interactive Beginner Walkthrough */}
          <div className="brut space-y-3.5">
            <div>
              <div className="section-label">START IN 60 SECONDS</div>
              <h3 className="card-title !mb-0.5">4 Simple Steps to Try NullCap Right Now</h3>
              <p className="small-muted m-0 text-xs">
                Click any step below to jump straight into that feature — no wallet or real money required.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="brut-soft flex flex-col justify-between gap-3">
                <div>
                  <div className="badge-inline blue mb-2">STEP 1 · ZERO JARGON</div>
                  <div className="font-semibold text-sm text-[var(--ink)] mb-1">
                    Try the 3-Button Beginner Playground
                  </div>
                  <p className="small-muted m-0 text-xs leading-relaxed">
                    Want the easiest possible start? Open <strong>SIMPLE MODE</strong> to test blocking a $50 AI hack,
                    catching a fake airdrop drainer, and creating a private receiving address in plain English.
                  </p>
                </div>
                <div>
                  <button type="button" className="pill pill-lime" onClick={onOpenSimpleMode}>
                    Open Simple Mode <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="brut-soft flex flex-col justify-between gap-3">
                <div>
                  <div className="badge-inline lime mb-2">STEP 2 · STOP SCAMS</div>
                  <div className="font-semibold text-sm text-[var(--ink)] mb-1">
                    Scan Any Link, Wallet, or Signature
                  </div>
                  <p className="small-muted m-0 text-xs leading-relaxed">
                    Go to <strong>ANTI-DRAIN</strong> and click <em>Fake Site (Homoglyph)</em> or paste any URL/wallet.
                    Green electric border = safe; crimson alert = scam blocked with exact reason.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    className="pill"
                    onClick={() => onNavigateTab('scan')}
                  >
                    Open Anti-Drain Shield <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="brut-soft flex flex-col justify-between gap-3">
                <div>
                  <div className="badge-inline mb-2">STEP 3 · SEE ENCRYPTION</div>
                  <div className="font-semibold text-sm text-[var(--ink)] mb-1">
                    Compare Your View vs Public BscScan
                  </div>
                  <p className="small-muted m-0 text-xs leading-relaxed">
                    Open <strong>AI CARD</strong> and toggle <strong>Decrypted (KMS) | Encrypted (BscScan)</strong>.
                    You see your real <code>cUSDT</code> balance; public block explorers only see unreadable ciphertext.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    className="pill"
                    onClick={() => onNavigateTab('card')}
                  >
                    Open AI Card Vault <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="brut-soft flex flex-col justify-between gap-3">
                <div>
                  <div className="badge-inline orange mb-2">STEP 4 · CONNECT YOUR AI</div>
                  <div className="font-semibold text-sm text-[var(--ink)] mb-1">
                    Arm Claude Code, Codex, Hermes, or Any Agent
                  </div>
                  <p className="small-muted m-0 text-xs leading-relaxed">
                    Pick your agent&apos;s logo in <strong>FINANCE &amp; MCP</strong>, click <strong>Copy</strong>, and paste once.
                    Your own AI immediately gains 22 anti-drain, revoke &amp; private payment tools.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    className="pill pill-blue"
                    onClick={() => onNavigateTab('setup', { finance: 'card' })}
                  >
                    <Terminal size={13} /> Copy Agent MCP Config <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Plain-English Glossary */}
          <div className="brut space-y-3">
            <div>
              <div className="section-label">PLAIN-ENGLISH DICTIONARY</div>
              <h3 className="card-title !mb-0.5">Crypto Terms Explained Without Jargon</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {GLOSSARY_ITEMS.map((item) => (
                <div key={item.term} className="brut-soft space-y-1">
                  <div className="font-mono text-xs font-bold text-[var(--ink)]">{item.term}</div>
                  <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">{item.plain}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Beginner FAQ */}
          <div className="brut space-y-3">
            <div className="flex items-center gap-2">
              <HelpCircle size={16} style={{ color: 'var(--blue-fg)' }} />
              <h3 className="card-title !m-0">Frequently Asked Questions</h3>
            </div>
            <div className="space-y-2">
              {FAQ_ITEMS.map((faq) => (
                <details
                  key={faq.q}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-2)]/70 px-3.5 py-2.5"
                >
                  <summary className="cursor-pointer text-xs sm:text-sm font-semibold text-[var(--ink)]">
                    {faq.q}
                  </summary>
                  <p className="mt-2 mb-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {/* VIEW 2: DEVELOPER, ARCHITECTURE & HACKATHON DOCS */}
      {docsView === 'technical' && (
        <motion.div
          key="docs-technical"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: FRAMER_EASE }}
          className="space-y-5"
        >
          {/* Architecture SVG Visual */}
          <div className="brut space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="section-label">SYSTEM ARCHITECTURE (v2.1.0)</div>
                <h3 className="card-title !mb-0.5">4-Layer Privacy &amp; Anti-Drain Pipeline</h3>
              </div>
              <span className="badge-inline lime">87/87 AUTOMATED TESTS · 30 LIVE BSC TESTNET TXS</span>
            </div>
            <div className="rounded-xl border border-[var(--border-color)] bg-[#07090d] p-2 overflow-hidden">
              <img
                src="/architecture.svg"
                alt="NullCap v2.1.0 Full-Stack Privacy and Anti-Drain Architecture"
                className="w-full h-auto block rounded-lg"
              />
            </div>
          </div>

          {/* Live Verified Smart Contracts Registry */}
          <div className="brut space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="section-label">VERIFIED ON-CHAIN DEPLOYMENTS</div>
                <h3 className="card-title !mb-0.5">Smart Contracts &amp; Ecosystem Addresses</h3>
              </div>
              <span className="badge-inline blue">4/4 SOURCIFY EXACT_MATCH</span>
            </div>

            <div className="space-y-2">
              {VERIFIED_CONTRACTS.map((c) => (
                <div key={c.address} className="list-row">
                  <div className="list-row-head">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--ink)]">{c.name}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{c.role}</div>
                    </div>
                    <span className="badge-inline">{c.chain}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 pt-1.5 border-t border-[var(--border-color)]">
                    <code className="text-[0.73rem] break-all text-[var(--ink)]">{c.address}</code>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        className="pill"
                        style={{ padding: '3px 9px', fontSize: '0.68rem' }}
                        onClick={() => handleCopy(c.address)}
                      >
                        {copiedAddr === c.address ? (
                          <Check size={11} style={{ color: 'var(--green-fg)' }} />
                        ) : (
                          <Copy size={11} />
                        )}
                        {copiedAddr === c.address ? 'Copied' : 'Copy'}
                      </button>
                      <a
                        href={c.bscScan}
                        target="_blank"
                        rel="noreferrer"
                        className="pill"
                        style={{ textDecoration: 'none', padding: '3px 9px', fontSize: '0.68rem' }}
                      >
                        BscScan <ExternalLink size={11} />
                      </a>
                      {c.sourcify && (
                        <a
                          href={c.sourcify}
                          target="_blank"
                          rel="noreferrer"
                          className="pill pill-lime"
                          style={{ textDecoration: 'none', padding: '3px 9px', fontSize: '0.68rem' }}
                        >
                          Sourcify <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 22-Tool MCP Server & REST API Catalog */}
          <div className="brut space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="section-label">MCP SPEC 2025-03-26 · STREAMABLE HTTP + STDIO</div>
                <h3 className="card-title !mb-0.5">22 Live MCP Tools &amp; REST API Reference</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="pill pill-lime"
                  style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                  onClick={() => onNavigateTab('setup', { finance: 'card' })}
                >
                  <Terminal size={12} /> Copy Agent Config
                </button>
                <a
                  href={`${apiBase}/openapi.json`}
                  target="_blank"
                  rel="noreferrer"
                  className="pill"
                  style={{ textDecoration: 'none', padding: '5px 11px', fontSize: '0.72rem' }}
                >
                  OpenAPI 3.1.0 <ExternalLink size={12} />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {MCP_GROUPS.map((grp) => (
                <div key={grp.title} className="brut-soft space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--ink)]">
                    <Layers size={13} style={{ color: 'var(--blue-fg)' }} />
                    {grp.title}
                  </div>
                  <ul className="m-0 pl-4 space-y-1 text-[0.73rem] text-[var(--ink-muted)] font-mono">
                    {grp.tools.map((tool) => (
                      <li key={tool}>{tool}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Chrome Extension & Execution Model */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="brut space-y-2">
              <div className="section-label">BROWSER WALLET GUARD</div>
              <h3 className="card-title !mb-1">Install Chrome / Brave MV3 Extension</h3>
              <ol className="m-0 pl-5 space-y-1.5 text-xs text-[var(--ink-muted)] leading-relaxed">
                <li>Clone <code>github.com/oxbfnohom/nullcap</code> locally.</li>
                <li>Open <code>chrome://extensions</code> (or <code>brave://extensions</code>) and enable <strong>Developer mode</strong>.</li>
                <li>Click <strong>Load unpacked</strong> and select the <code>./extension/</code> folder (`8/8` automated tests pass).</li>
              </ol>
            </div>

            <div className="brut space-y-2">
              <div className="section-label">TRANSPARENT EXECUTION MODEL</div>
              <h3 className="card-title !mb-1">Instant Sandbox vs Live BSC Testnet 97</h3>
              <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                Playground actions run a sub-second local FHE mirror (`SQLite WAL` + `AES-256-GCM`) so demos never stall on 25-second testnet blocks.
                All <strong>30 BscScan proofs</strong>, <strong>Live Zama KMS Decrypt</strong>, <strong>Nym 5-Hop RPC</strong>, and <strong>AnomaPay Rust-WASM ARM</strong> checks run against real live networks.
              </p>
              <button
                type="button"
                className="pill mt-1"
                style={{ padding: '5px 11px', fontSize: '0.72rem' }}
                onClick={() => onNavigateTab('judge')}
              >
                Open /judge Proof Console <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}
