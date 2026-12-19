import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  CreditCard,
  ExternalLink,
  EyeOff,
  FileCode2,
  Globe,
  Info,
  KeyRound,
  Layers,
  Lightbulb,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { FRAMER_EASE } from './MotionPrimitives';
import { TabId } from './types';

export interface DocsTabProps {
  apiBase: string;
  mcpEndpointUrl: string;
  tabDir: number;
  onNavigateTab: (
    target: TabId,
    sub?: { finance?: 'card' | 'payroll'; stealth?: 'traps' | 'markets' | 'anomapay' }
  ) => void;
  onOpenSimpleMode: () => void;
  onStartTour: () => void;
}

type QuickstartClient = 'browser' | 'claude-code' | 'codex' | 'hermes' | 'other';

interface UseCaseRow {
  id: string;
  icon: React.ReactNode;
  title: string;
  tag: string;
  problem: string;
  solution: string;
  benefit: string;
  actionLabel: string;
  targetTab: TabId;
  sub?: { finance?: 'card' | 'payroll'; stealth?: 'traps' | 'markets' | 'anomapay' };
}

const USE_CASES: UseCaseRow[] = [
  {
    id: 'uc-ai-cap',
    icon: <CreditCard size={15} />,
    title: 'Prevent AI agents from draining your treasury via prompt injection',
    tag: 'Zama FHEVM',
    problem:
      'Giving an autonomous AI agent direct access to a normal crypto wallet means a single prompt injection or rogue HTTP 402 API can charge $500+ or run a rapid micro-drain loop until the wallet hits $0.',
    solution:
      'NullCapVault (ERC-7984 cUSDT) stores your card total cap, per-call cap, and rolling hourly velocity cap as encrypted Zama FHE euint64 values. Branchless FHE.select silently settles $0.00 whenever a rogue charge exceeds your hidden policy.',
    benefit:
      'Your main wallet key is never exposed, attackers cannot probe your hidden limits via revert errors, and legitimate $1 API calls succeed seamlessly.',
    actionLabel: 'Try AI Card Vault',
    targetTab: 'card',
  },
  {
    id: 'uc-antidrain',
    icon: <ShieldAlert size={15} />,
    title: 'Block phishing lookalike websites, Permit2 & Seaport $0 drainers before signing',
    tag: '16-Vector Shield',
    problem:
      'Modern Web3 drainers disguise fake domains using Cyrillic homoglyph letters (pаncakeswap.finance), hidden Punycode, Seaport Dutch auctions decaying to $0, unlimited ERC-20 approve, and blind eth_sign hashes.',
    solution:
      'NullCap runs a clean-room 16-vector firewall + Chrome/Brave MV3 extension + Nym-Private Shadow-Fork Simulator (live eth_getCode opcode disassembly + eth_call) with zero false positives on legitimate PancakeSwap swaps and revokes.',
    benefit:
      'Everyday crypto users paste any URL, address, or transaction into one input box and instantly get an emerald SAFE or crimson BLOCKED verdict in plain English.',
    actionLabel: 'Open Anti-Drain Shield',
    targetTab: 'scan',
  },
  {
    id: 'uc-eip7702',
    icon: <KeyRound size={15} />,
    title: 'Rescue wallets hijacked by EIP-7702 auto-sweepers at $0 gas cost',
    tag: 'BSC Pascal 7702',
    problem:
      'Once an EOA signs a malicious EIP-7702 delegation (0xef0100...), any BNB you deposit to pay revoke gas is immediately stolen in the same block by the sweeper bot — trapping the victim permanently.',
    solution:
      'NullCap detects 0xef0100 bytecode live and sponsors a Type-4 (0x04) rescue transaction resetting the victim delegation back to 0x0000...0000 while paying the gas from a clean sponsor relayer (proven in 5 live BSC Testnet TXs).',
    benefit:
      'Infected wallets with 0 tBNB can be cleaned back to 0x without losing a single cent of rescue gas to sweeper bots.',
    actionLabel: 'Inspect EIP-7702 Rescue',
    targetTab: 'scan',
  },
  {
    id: 'uc-nym',
    icon: <Globe size={15} />,
    title: 'Hide your real IP address, RPC queries & pending trade intent',
    tag: 'Nym 5-Hop Mixnet',
    problem:
      'Even if smart-contract amounts are encrypted, standard wallets & AI bots leak your home IP address, browser headers, and pending eth_call simulations directly to centralized RPC nodes and API providers.',
    solution:
      'NullCap embeds @nymproject/mix-fetch (5-hop Sphinx mixnet) directly inside a standards-compliant JSON-RPC proxy (/rpc/bsc-testnet) with an RLP anti-drain firewall + HTTP PII scrubber (strips emails, API secrets & headers).',
    benefit:
      'MetaMask wallets, dApps, and AI agents gain 1-click 5-hop network unlinkability (Direct IP ≠ Nym Exit IP) with 0% metadata correlation.',
    actionLabel: 'Inspect Nym Route & Proofs',
    targetTab: 'judge',
  },
  {
    id: 'uc-anomapay',
    icon: <EyeOff size={15} />,
    title: 'Send & receive private payments without leaking 5/5 details on BscScan',
    tag: 'AnomaPay ARM',
    problem:
      'Standard BEP-20 transfers expose sender, receiver, exact amount, wallet graph, and RPC IP (5/5 public metadata) to anyone watching BscScan.',
    solution:
      'NullCap integrates the official @anomaorg/anoma-app-sdk (Rust-WASM ARM) to derive 135-byte CRC32 PayAddresses, generate single-spend resource nullifiers bound to AnomaPay BSC ProtocolAdapter, and settle scannable QR Private Pay Links.',
    benefit:
      'Non-technical users understand privacy visually (5/5 leaked vs 0/5 leaked) and can request or send private funds in 2 clicks.',
    actionLabel: 'Open AnomaPay Studio',
    targetTab: 'stealth',
    sub: { stealth: 'anomapay' },
  },
  {
    id: 'uc-enterprise',
    icon: <Lock size={15} />,
    title: 'Run confidential payroll, sealed-bid auctions, blind OTC dark-pool & audit compliance',
    tag: 'DeFi & Compliance',
    problem:
      'DAOs and trading teams cannot pay salaries, bid in RFQs, match OTC orders, or prove solvency on-chain without exposing salaries, reserve prices, or total treasury holdings to competitors and MEV bots.',
    solution:
      'NullCapVault, NullCapDarkPool, and NullCapAegis execute atomic per-recipient payroll, anti-MEV sealed-bid auctions (FHE.gt + eaddress), homomorphic midpoint dark-pool matching, constant-gas Phantom Chaff (exact 531,103 == 531,103 gas), FHE honeypot tripwires, and single-receipt auditor disclosure (FHE.allow).',
    benefit:
      'Full institutional confidentiality on-chain with selective compliance proofs when an auditor needs to verify exactly one transaction.',
    actionLabel: 'Open Stealth Lab & Dark-Pool',
    targetTab: 'stealth',
    sub: { stealth: 'markets' },
  },
  {
    id: 'uc-mcp',
    icon: <Terminal size={15} />,
    title: 'Arm Claude Code, OpenAI Codex, Hermes & any AI agent with 22 live security tools',
    tag: 'Universal MCP',
    problem:
      'Developers and traders already run autonomous agents in Claude Code, OpenAI Codex, Hermes, Cursor, or Windsurf — they want anti-drain scanning, wallet revoking, and private payments right inside their own chat/agent loop.',
    solution:
      'NullCap ships a Spec 2025-03-26 Streamable HTTP + Stdio MCP Server exposing 22 live tools (led by 1-call nullcap_smart_antidrain with auto-revoke preparation).',
    benefit:
      'Pick your agent logo, copy 1 snippet, and your AI gains live scam protection, wallet rescue, and FHE private payments immediately.',
    actionLabel: 'Open 1-Click MCP Hub',
    targetTab: 'setup',
    sub: { finance: 'card' },
  },
];

const TASK_MATRIX: Array<{
  goal: string;
  option: string;
  target: TabId;
  sub?: { finance?: 'card' | 'payroll'; stealth?: 'traps' | 'markets' | 'anomapay' };
  simple?: boolean;
}> = [
  {
    goal: 'Try NullCap in 30 seconds with zero crypto jargon',
    option: 'Simple Beginner Mode (3 buttons)',
    target: 'card',
    simple: true,
  },
  {
    goal: 'Check if a website link, wallet, or signature is a scam',
    option: 'All-in-One Anti-Drain Shield (16 Vectors)',
    target: 'scan',
  },
  {
    goal: 'Give an AI bot an encrypted cUSDT spending limit',
    option: 'AI Card & Private Vault (ERC-7984)',
    target: 'card',
  },
  {
    goal: 'Connect Claude Code, OpenAI Codex, Hermes, or Cursor',
    option: 'Universal 1-Click MCP Hub (22 Tools)',
    target: 'setup',
    sub: { finance: 'card' },
  },
  {
    goal: 'Generate a 135-byte AnomaPay PayAddress or match OTC blind orders',
    option: 'Stealth Lab (Dark-Pool, Aegis & AnomaPay)',
    target: 'stealth',
    sub: { stealth: 'anomapay' },
  },
  {
    goal: 'Verify all 30 live BSC Testnet TXs, Zama KMS & Nym Exit IP',
    option: 'Zero-Wallet Judge Console (/judge)',
    target: 'judge',
  },
];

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

const MCP_GROUPS = [
  {
    title: 'Anti-Drain & Wallet Rescue (6)',
    tools: [
      'nullcap_smart_antidrain — 1-call universal scan + auto-revoke prep',
      'nullcap_check_domain — Homoglyph, Punycode & typosquat check',
      'nullcap_guard_tx — 16-vector pre-sign firewall (Seaport/Permit2/DAI/Safe)',
      'nullcap_scan_eip7702 — Live 0xef0100 sweeper bytecode scan',
      'nullcap_rescue_revoke — ERC-20/NFT revoke & 0-gas Type-4 clear',
      'nullcap_shadow_simulate — Live BSC eth_getCode + eth_call over Nym',
    ],
  },
  {
    title: 'Confidential Finance & Cards (7)',
    tools: [
      'nullcap_get_status — Read active cards, handles & Nym status',
      'nullcap_agent_command — Safe natural-language AI payment + PII scrub',
      'nullcap_pay_x402 — Confidential HTTP 402 spend inside FHE caps',
      'nullcap_batch_payroll — Atomic multi-recipient private payroll',
      'nullcap_sealed_bid — Anti-MEV sealed-bid auction (FHE.gt)',
      'nullcap_private_invoice — Create/pay QR private payment links',
      'nullcap_compliance_disclose — Scoped FHE.allow single-receipt audit',
    ],
  },
  {
    title: 'Nym Mixnet & On-Chain Proofs (4)',
    tools: [
      'nullcap_live_kms_decrypt — Live Zama Gateway 10901 KMS decryption',
      'nullcap_probe_nym_rpc — Live BSC Testnet RPC probe over 5-hop Nym',
      'nullcap_export_evidence — Verifiable privacy & audit evidence JSON',
      'nullcap_anomapay_payaddress — 135B CRC32 PayAddress & Rust-WASM ARM',
    ],
  },
  {
    title: 'Stealth Lab · Dark-Pool · Aegis (5)',
    tools: [
      'nullcap_phantom_chaff — Constant-gas FHE enc(0) timing decoy burst',
      'nullcap_blind_solvency — FHE.ge solvency proof without balance leak',
      'nullcap_stealth_shield — Duress Mirage & Encrypted Dead-Man Switch',
      'nullcap_darkpool_intent — Zero-leakage FHE.le midpoint OTC match',
      'nullcap_aegis_suite — Honeypot Tripwire, Blind AI Escrow & Syndicate',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Do I need MetaMask or real money to try NullCap?',
    a: 'No. You can test SIMPLE MODE, scan phishing links and EIP-7702 sweepers in ANTI-DRAIN, toggle Decrypted vs Encrypted vault views, and verify all 30 live BSC Testnet BscScan links without connecting a wallet or spending real funds.',
  },
  {
    q: 'Does NullCap ever ask for my seed phrase or main wallet private key?',
    a: 'Never. AI agents only use disposable, encrypted-cap virtual cards — even if an AI gets prompt-injected, your main wallet stays untouched.',
  },
  {
    q: 'How is Instant Sandbox different from Live BSC Testnet Chain 97?',
    a: 'Quick demo buttons mirror NullCapVault branchless logic in sub-second latency so users never wait 25s per testnet block. All 30 BscScan proofs, Live Zama KMS Decrypt, Nym 5-Hop RPC, and MetaMask Chain 97 buttons run directly against live networks.',
  },
  {
    q: 'How do I protect MetaMask, Rabby, or OKX Wallet automatically on every Web3 site?',
    a: 'Load ./extension/ in Chrome, Brave, or Edge (chrome://extensions → Developer mode → Load unpacked). It scans sites and intercepts drainer pop-ups before you sign.',
  },
];

const SIDEBAR_GROUPS = [
  {
    heading: 'Getting Started',
    items: [
      { id: 'doc-overview', label: 'Overview' },
      { id: 'doc-quickstart', label: 'Get started' },
      { id: 'doc-usecases', label: 'Use cases solved' },
      { id: 'doc-matrix', label: 'Use NullCap everywhere' },
    ],
  },
  {
    heading: 'Core Architecture',
    items: [
      { id: 'doc-architecture', label: '4-Layer privacy stack' },
      { id: 'doc-contracts', label: 'Verified contracts (97)' },
    ],
  },
  {
    heading: 'Integrations & Reference',
    items: [
      { id: 'doc-mcp', label: '22-Tool MCP server' },
      { id: 'doc-faq', label: 'FAQ & extension' },
    ],
  },
];

export function DocsTab({
  apiBase,
  mcpEndpointUrl,
  tabDir,
  onNavigateTab,
  onOpenSimpleMode,
  onStartTour,
}: DocsTabProps) {
  const [activeSection, setActiveSection] = useState<string>('doc-overview');
  const [quickstartClient, setQuickstartClient] = useState<QuickstartClient>('claude-code');
  const [openUseCases, setOpenUseCases] = useState<Record<string, boolean>>({ 'uc-ai-cap': true });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleUseCase = (id: string) => {
    setOpenUseCases((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const quickstartCode =
    quickstartClient === 'claude-code'
      ? `claude mcp add --transport http nullcap ${mcpEndpointUrl}`
      : quickstartClient === 'codex'
        ? `[mcp_servers.nullcap]\nurl = "${mcpEndpointUrl}"\nenabled = true`
        : quickstartClient === 'hermes'
          ? `mcp_servers:\n  nullcap:\n    url: "${mcpEndpointUrl}"\n    transport: "streamable-http"\n    tools:\n      - nullcap_smart_antidrain\n      - nullcap_pay_x402`
          : quickstartClient === 'other'
            ? JSON.stringify({ mcpServers: { nullcap: { url: mcpEndpointUrl } } }, null, 2)
            : `git clone https://github.com/oxbfnohom/nullcap.git\ncd nullcap && npm run verify:all\nnpm run server:dev   # Terminal 1 (Nym 5-Hop + 22 MCP Tools)\nnpm run web:dev      # Terminal 2 (http://localhost:5173)`;

  return (
    <motion.section
      key="view-docs"
      initial={{ opacity: 0, x: tabDir * 20, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -16, filter: 'blur(3px)' }}
      transition={{ duration: 0.26, ease: FRAMER_EASE }}
      className="rb-docs-shell"
    >
      {/* Column 1: Left Sidebar Navigation (Claude Code Docs pattern) */}
      <aside className="rb-docs-sidebar" aria-label="Documentation Pages">
        <div className="rb-docs-sidebar-sticky">
          <div className="flex items-center gap-2 mb-4 px-2">
            <BookOpen size={14} style={{ color: 'var(--blue-fg)' }} />
            <span className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--ink)]">
              NullCap Docs
            </span>
          </div>

          <nav className="space-y-4">
            {SIDEBAR_GROUPS.map((grp) => (
              <div key={grp.heading} className="space-y-1">
                <div className="px-2.5 font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                  {grp.heading}
                </div>
                {grp.items.map((item) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className={`rb-docs-nav-item ${active ? 'active' : ''}`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ))}

            <div className="pt-3 border-t border-[var(--border-color)] space-y-1">
              <div className="px-2.5 font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                External Links
              </div>
              <a
                href="https://github.com/oxbfnohom/nullcap"
                target="_blank"
                rel="noreferrer"
                className="rb-docs-nav-item"
              >
                GitHub Repository <ExternalLink size={11} className="ml-auto opacity-70" />
              </a>
              <a
                href="https://render.com/deploy?repo=https://github.com/oxbfnohom/nullcap"
                target="_blank"
                rel="noreferrer"
                className="rb-docs-nav-item"
              >
                Deploy Backend (Render) <ExternalLink size={11} className="ml-auto opacity-70" />
              </a>
              <a
                href="https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe"
                target="_blank"
                rel="noreferrer"
                className="rb-docs-nav-item"
              >
                BscScan Verified Vault <ExternalLink size={11} className="ml-auto opacity-70" />
              </a>
            </div>
          </nav>
        </div>
      </aside>

      {/* Column 2: Centered Editorial Documentation Body */}
      <article className="rb-docs-main space-y-8">
        {/* Section 1: Overview Header (Eyebrow + H1 + Actions + Lead) */}
        <header id="doc-overview" className="scroll-mt-24 space-y-3 pb-6 border-b border-[var(--border-color)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
              GETTING STARTED
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="pill pill-lime"
                style={{ padding: '4px 11px', fontSize: '0.72rem' }}
                onClick={onStartTour}
              >
                <Compass size={12} /> Start Interactive Guide
              </button>
              <a
                href="https://github.com/oxbfnohom/nullcap"
                target="_blank"
                rel="noreferrer"
                className="pill"
                style={{ textDecoration: 'none', padding: '4px 10px', fontSize: '0.72rem' }}
              >
                GitHub <ExternalLink size={11} />
              </a>
            </div>
          </div>

          <h1 className="m-0 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
            NullCap Overview
          </h1>

          <p className="m-0 text-sm sm:text-[0.98rem] text-[var(--ink-muted)] leading-relaxed">
            <strong>NullCap</strong> is a full-stack privacy and anti-drain protection layer for wallets and autonomous AI agents on{' '}
            <strong>BNB Chain</strong>. It combines encrypted on-chain spending limits (<strong>Zama FHEVM</strong>),
            5-hop network IP privacy (<strong>Nym Mixnet</strong>), zero-leak receiving addresses (<strong>Official AnomaPay ARM</strong>),
            and a 16-vector phishing &amp; EIP-7702 rescue firewall in one unified platform.
          </p>

          <p className="m-0 text-sm text-[var(--ink-muted)] leading-relaxed">
            Whether you are an everyday crypto user checking if a website is a scam before connecting MetaMask, or a developer arming{' '}
            <strong>Claude Code</strong>, <strong>OpenAI Codex</strong>, or <strong>Hermes</strong> with 22 live MCP security tools,
            NullCap keeps your private key safe and your financial activity confidential.
          </p>

          {/* Info Callout (Claude Code Docs pattern) */}
          <div role="note" className="rb-docs-callout info">
            <Info size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--blue-fg)' }} />
            <div className="text-xs sm:text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
              <strong className="text-[var(--ink)]">New to Web3 privacy?</strong> You do not need MetaMask or real money to explore NullCap.
              Click{' '}
              <button type="button" className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0" onClick={onStartTour}>
                Start Interactive Guide
              </button>{' '}
              for a live step-by-step walkthrough, or switch to{' '}
              <button type="button" className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0" onClick={onOpenSimpleMode}>
                Simple Mode
              </button>{' '}
              for a 3-button zero-jargon playground.
            </div>
          </div>
        </header>

        {/* Section 2: Get Started (Tabbed Quickstart like Claude Code Docs) */}
        <section id="doc-quickstart" className="scroll-mt-24 space-y-3.5">
          <div>
            <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              Get started
            </h2>
            <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
              Pick how you want to use NullCap — attach directly to your AI agent in 1 command, or run the full monorepo locally:
            </p>
          </div>

          <div className="rb-docs-underline-tabs" role="tablist" aria-label="Quickstart platform">
            {(
              [
                ['claude-code', 'Claude Code'],
                ['codex', 'OpenAI Codex'],
                ['hermes', 'Hermes'],
                ['other', 'Other MCP Agents'],
                ['browser', 'Local Full-Stack'],
              ] as Array<[QuickstartClient, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={quickstartClient === id}
                onClick={() => setQuickstartClient(id)}
                className={`rb-docs-underline-tab ${quickstartClient === id ? 'active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-2)]/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[0.7rem] text-[var(--ink-muted)]">
                {quickstartClient === 'claude-code'
                  ? 'Terminal (Claude Code CLI)'
                  : quickstartClient === 'codex'
                    ? '~/.codex/config.toml'
                    : quickstartClient === 'hermes'
                      ? '~/.hermes/config.yaml'
                      : quickstartClient === 'other'
                        ? 'mcp.json (Cursor · Windsurf · VS Code · Cline · Zed)'
                        : 'Clone & verify all 87 tests + live Nym & MCP'}
              </span>
              <button
                type="button"
                className="pill"
                style={{ padding: '3px 9px', fontSize: '0.7rem' }}
                onClick={() => handleCopy(`qs-${quickstartClient}`, quickstartCode)}
              >
                {copiedKey === `qs-${quickstartClient}` ? (
                  <Check size={12} style={{ color: 'var(--green-fg)' }} />
                ) : (
                  <Copy size={12} />
                )}
                {copiedKey === `qs-${quickstartClient}` ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="code-block !m-0" style={{ fontSize: '0.75rem' }}>
              {quickstartCode}
            </pre>
          </div>

          {/* Tip Callout */}
          <div role="note" className="rb-docs-callout tip">
            <Lightbulb size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--green-fg)' }} />
            <div className="text-xs sm:text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
              <strong className="text-[var(--ink)]">Tip:</strong> Need the visual 4-agent selector with ready-to-paste prompts and a live MCP ping check? Open{' '}
              <button
                type="button"
                className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0"
                onClick={() => onNavigateTab('setup', { finance: 'card' })}
              >
                FINANCE &amp; MCP → 3. Create Card &amp; Real MCP (22 Tools)
              </button>
              .
            </div>
          </div>
        </section>

        {/* Section 3: Use Cases Solved (Grouped Vertical Accordion — exact Claude Code Docs pattern!) */}
        <section id="doc-usecases" className="scroll-mt-24 space-y-3.5">
          <div>
            <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              Use cases NullCap solves
            </h2>
            <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
              Click any real-world problem below to inspect how NullCap solves it, what benefit you get, and jump straight to the live tool:
            </p>
          </div>

          <div className="rb-docs-accordion">
            {USE_CASES.map((uc) => {
              const expanded = Boolean(openUseCases[uc.id]);
              return (
                <div key={uc.id} className="rb-docs-accordion-item">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleUseCase(uc.id)}
                    className="rb-docs-accordion-trigger"
                  >
                    <ChevronRight
                      size={15}
                      className={`shrink-0 transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
                      style={{ color: 'var(--ink-subtle)' }}
                    />
                    <span className="shrink-0" style={{ color: 'var(--blue-fg)' }}>
                      {uc.icon}
                    </span>
                    <span className="text-left text-xs sm:text-[0.86rem] font-semibold text-[var(--ink)] flex-1">
                      {uc.title}
                    </span>
                    <span className="badge-inline hidden sm:inline-flex shrink-0">{uc.tag}</span>
                  </button>

                  {expanded && (
                    <div className="rb-docs-accordion-body">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
                        <div className="space-y-1">
                          <div className="font-mono text-[0.64rem] uppercase tracking-wider" style={{ color: 'var(--pink-fg)' }}>
                            THE PROBLEM
                          </div>
                          <p className="m-0 text-[var(--ink-muted)]">{uc.problem}</p>
                        </div>
                        <div className="space-y-1">
                          <div className="font-mono text-[0.64rem] uppercase tracking-wider" style={{ color: 'var(--blue-fg)' }}>
                            HOW NULLCAP SOLVES IT
                          </div>
                          <p className="m-0 text-[var(--ink-muted)]">{uc.solution}</p>
                        </div>
                        <div className="space-y-1">
                          <div className="font-mono text-[0.64rem] uppercase tracking-wider" style={{ color: 'var(--green-fg)' }}>
                            YOUR BENEFIT
                          </div>
                          <p className="m-0 text-[var(--ink)]">{uc.benefit}</p>
                        </div>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[0.68rem] text-[var(--ink-subtle)]">
                          Category: {uc.tag}
                        </span>
                        <button
                          type="button"
                          className="pill pill-lime"
                          style={{ padding: '4px 11px', fontSize: '0.72rem' }}
                          onClick={() => onNavigateTab(uc.targetTab, uc.sub)}
                        >
                          {uc.actionLabel} <ArrowRight size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 4: "What do I want to do?" Clean 2-Column Matrix (Claude Code Docs pattern) */}
        <section id="doc-matrix" className="scroll-mt-24 space-y-3.5">
          <div>
            <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              Use NullCap everywhere
            </h2>
            <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
              Match your immediate goal to the fastest screen inside NullCap:
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] overflow-hidden">
            <table className="rb-docs-table">
              <thead>
                <tr>
                  <th>What I want to do</th>
                  <th>Best option in NullCap</th>
                </tr>
              </thead>
              <tbody>
                {TASK_MATRIX.map((row) => (
                  <tr key={row.goal}>
                    <td className="text-xs sm:text-sm text-[var(--ink-muted)]">{row.goal}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          row.simple
                            ? onOpenSimpleMode()
                            : onNavigateTab(row.target, row.sub)
                        }
                        className="text-left text-xs sm:text-sm font-semibold underline text-[var(--ink)] hover:opacity-80 cursor-pointer bg-transparent border-0 p-0 inline-flex items-center gap-1"
                      >
                        {row.option} <ArrowRight size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 5: 4-Layer Architecture Visual */}
        <section id="doc-architecture" className="scroll-mt-24 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                4-Layer privacy &amp; security architecture
              </h2>
              <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
                Every request flows through PII scrubbing, 16-vector anti-drain inspection, Nym 5-hop mixnet routing, and Zama FHEVM encrypted settlement.
              </p>
            </div>
            <span className="badge-inline lime">87/87 TESTS · 30 LIVE TXS</span>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[#07090d] p-2 overflow-hidden">
            <img
              src="/architecture.svg"
              alt="NullCap v2.1.0 Full-Stack Privacy and Anti-Drain Architecture"
              className="w-full h-auto block rounded-lg"
            />
          </div>
        </section>

        {/* Section 6: Verified Smart Contracts Registry */}
        <section id="doc-contracts" className="scroll-mt-24 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                Verified smart contracts (Chain 97 &amp; BSC 56)
              </h2>
              <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
                All 4 core contracts are live on BNB Smart Chain Testnet with Sourcify <code>exact_match</code> verification:
              </p>
            </div>
            <span className="badge-inline blue">4/4 SOURCIFY EXACT_MATCH</span>
          </div>

          <div className="space-y-2">
            {VERIFIED_CONTRACTS.map((c) => (
              <div key={c.address} className="list-row">
                <div className="list-row-head">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink)] flex items-center gap-1.5">
                      <FileCode2 size={14} style={{ color: 'var(--blue-fg)' }} />
                      {c.name}
                    </div>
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
                      onClick={() => handleCopy(c.address, c.address)}
                    >
                      {copiedKey === c.address ? (
                        <Check size={11} style={{ color: 'var(--green-fg)' }} />
                      ) : (
                        <Copy size={11} />
                      )}
                      {copiedKey === c.address ? 'Copied' : 'Copy'}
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
        </section>

        {/* Section 7: 22-Tool MCP Reference */}
        <section id="doc-mcp" className="scroll-mt-24 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                22-Tool MCP server reference
              </h2>
              <p className="mt-1 mb-0 text-sm text-[var(--ink-muted)]">
                Full Model Context Protocol <code>2025-03-26</code> compliance over Streamable HTTP and Stdio:
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="pill pill-lime"
                style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                onClick={() => onNavigateTab('setup', { finance: 'card' })}
              >
                <Terminal size={12} /> Copy Agent Config
              </button>
              <a
                href={`${apiBase}/openapi.json`}
                target="_blank"
                rel="noreferrer"
                className="pill"
                style={{ textDecoration: 'none', padding: '4px 10px', fontSize: '0.72rem' }}
              >
                OpenAPI 3.1.0 <ExternalLink size={11} />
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
                <ul className="m-0 pl-4 space-y-1 text-[0.72rem] text-[var(--ink-muted)] font-mono">
                  {grp.tools.map((tool) => (
                    <li key={tool}>{tool}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Section 8: FAQ, Chrome Extension & Next Steps */}
        <section id="doc-faq" className="scroll-mt-24 space-y-4">
          <h2 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
            FAQ &amp; browser extension
          </h2>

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

          {/* Next Steps Bullets (Claude Code Docs ending rhythm) */}
          <div className="pt-4 border-t border-[var(--border-color)] space-y-2">
            <h3 className="m-0 text-base font-bold text-[var(--ink)]">Next steps</h3>
            <ul className="m-0 pl-5 space-y-1.5 text-sm text-[var(--ink-muted)]">
              <li>
                <button
                  type="button"
                  onClick={onStartTour}
                  className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0"
                >
                  Launch Interactive Beginner Guide
                </button>
                : walk through live scam blocking, encrypted balances, and 1-click AI agent setup.
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('judge')}
                  className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0"
                >
                  Open Zero-Wallet Judge Console (/judge)
                </button>
                : inspect all 30 live BSC Testnet TXs, live Zama KMS decrypt, and SQLite WAL audit logs.
              </li>
              <li>
                <a
                  href="https://github.com/oxbfnohom/nullcap"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-semibold text-[var(--ink)]"
                >
                  Browse Full Source Code on GitHub
                </a>
                : inspect Solidity contracts, 87/87 automated tests, Chrome MV3 extension, and Render Docker blueprint.
              </li>
            </ul>
          </div>
        </section>
      </article>

      {/* Column 3: Right Sticky "On This Page" TOC (Claude Code Docs pattern) */}
      <aside className="rb-docs-toc" aria-label="On this page">
        <div className="rb-docs-sidebar-sticky space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
            <Code2 size={12} />
            On this page
          </div>
          <div className="space-y-1 border-l border-[var(--border-color)] pl-3">
            {[
              ['doc-overview', 'Overview'],
              ['doc-quickstart', 'Get started'],
              ['doc-usecases', 'Use cases solved'],
              ['doc-matrix', 'Use NullCap everywhere'],
              ['doc-architecture', '4-Layer architecture'],
              ['doc-contracts', 'Verified contracts'],
              ['doc-mcp', '22-Tool MCP server'],
              ['doc-faq', 'FAQ & next steps'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className={`block w-full text-left text-xs py-1 transition-colors cursor-pointer bg-transparent border-0 ${
                  activeSection === id
                    ? 'font-semibold text-[var(--ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </motion.section>
  );
}
