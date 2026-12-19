import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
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

export type DocsPageId =
  | 'overview'
  | 'quickstart'
  | 'use-cases'
  | 'everywhere'
  | 'architecture'
  | 'contracts'
  | 'mcp'
  | 'faq';

type QuickstartClient = 'claude-code' | 'codex' | 'hermes' | 'other' | 'browser';

function GitHubIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

const DOC_PAGES: Array<{
  id: DocsPageId;
  group: string;
  eyebrow: string;
  label: string;
  toc: Array<{ id: string; label: string }>;
}> = [
  {
    id: 'overview',
    group: 'Getting Started',
    eyebrow: 'GETTING STARTED',
    label: 'Overview',
    toc: [
      { id: 'ov-intro', label: 'What is NullCap' },
      { id: 'ov-benefits', label: 'Core benefits' },
      { id: 'ov-try', label: 'Try without a wallet' },
    ],
  },
  {
    id: 'quickstart',
    group: 'Getting Started',
    eyebrow: 'GETTING STARTED',
    label: 'Get started',
    toc: [
      { id: 'qs-install', label: 'Connect in 1 click' },
      { id: 'qs-cloud', label: 'Cloud & local server' },
    ],
  },
  {
    id: 'use-cases',
    group: 'Getting Started',
    eyebrow: 'GETTING STARTED',
    label: 'Use cases solved',
    toc: [
      { id: 'uc-list', label: '7 problems solved' },
    ],
  },
  {
    id: 'everywhere',
    group: 'Getting Started',
    eyebrow: 'GETTING STARTED',
    label: 'Use NullCap everywhere',
    toc: [
      { id: 'ev-matrix', label: 'Goal to feature guide' },
      { id: 'ev-glossary', label: 'Plain-English glossary' },
    ],
  },
  {
    id: 'architecture',
    group: 'Core Architecture',
    eyebrow: 'CORE ARCHITECTURE',
    label: '4-Layer privacy stack',
    toc: [
      { id: 'ar-diagram', label: 'System diagram' },
      { id: 'ar-layers', label: 'Layer breakdown' },
      { id: 'ar-model', label: 'Sandbox vs Live 97' },
    ],
  },
  {
    id: 'contracts',
    group: 'Core Architecture',
    eyebrow: 'CORE ARCHITECTURE',
    label: 'Verified contracts (97)',
    toc: [
      { id: 'ct-core', label: 'Sourcify exact_match' },
      { id: 'ct-ecosystem', label: 'Zama & AnomaPay' },
    ],
  },
  {
    id: 'mcp',
    group: 'Integrations & Reference',
    eyebrow: 'INTEGRATIONS & REFERENCE',
    label: '22-Tool MCP server',
    toc: [
      { id: 'mc-tools', label: 'Tool catalog (22)' },
      { id: 'mc-spec', label: 'OpenAPI & spec' },
    ],
  },
  {
    id: 'faq',
    group: 'Integrations & Reference',
    eyebrow: 'INTEGRATIONS & REFERENCE',
    label: 'FAQ & extension',
    toc: [
      { id: 'fq-qa', label: 'Common questions' },
      { id: 'fq-ext', label: 'Chrome MV3 extension' },
    ],
  },
];

const SIDEBAR_GROUPS = ['Getting Started', 'Core Architecture', 'Integrations & Reference'];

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
      'Giving an autonomous AI agent direct access to a normal crypto wallet lets a single prompt injection or rogue API charge $500+ until the wallet hits $0.',
    solution:
      'NullCapVault (ERC-7984 cUSDT) encrypts total cap, per-call cap, and hourly velocity cap as Zama FHE euint64 values. Branchless FHE.select silently settles $0.00 on rogue charges.',
    benefit:
      'Your main wallet key stays untouched, attackers cannot probe your hidden caps, and legit $1 calls pass smoothly.',
    actionLabel: 'Open AI Card',
    targetTab: 'card',
  },
  {
    id: 'uc-antidrain',
    icon: <ShieldAlert size={15} />,
    title: 'Block phishing lookalike sites, Permit2 & Seaport $0 drainers before signing',
    tag: '16-Vector Shield',
    problem:
      'Scammers mimic official sites using Cyrillic homoglyph letters (pаncakeswap.finance), Punycode tricks, Seaport $0 Dutch orders, unlimited approvals, and blind eth_sign hashes.',
    solution:
      'NullCap runs a clean-room 16-vector firewall + Chrome/Brave MV3 extension + Nym Shadow-Fork Simulator with zero false positives on legit swaps and revokes.',
    benefit:
      'Paste any link, 0x wallet, or calldata into one box and get a clear emerald SAFE or crimson BLOCKED verdict immediately.',
    actionLabel: 'Open Anti-Drain',
    targetTab: 'scan',
  },
  {
    id: 'uc-eip7702',
    icon: <KeyRound size={15} />,
    title: 'Rescue wallets hijacked by EIP-7702 auto-sweepers at $0 gas cost',
    tag: 'BSC Pascal 7702',
    problem:
      'Once an EOA signs a malicious EIP-7702 delegation (0xef0100...), any BNB deposited to pay revoke gas gets stolen in the same block.',
    solution:
      'NullCap detects 0xef0100 live and sponsors a Type-4 (0x04) clear back to 0x0000...0000 while a clean relayer pays gas (5 live BSC Testnet proof TXs).',
    benefit:
      'Compromised wallets with 0 tBNB are restored to clean 0x without feeding gas to sweeper bots.',
    actionLabel: 'Inspect 7702 Rescue',
    targetTab: 'scan',
  },
  {
    id: 'uc-nym',
    icon: <Globe size={15} />,
    title: 'Hide your real IP address, RPC queries & pending trade intent',
    tag: 'Nym 5-Hop Mixnet',
    problem:
      'Standard wallets and AI bots leak your home IP address, headers, and pending eth_call dry-runs directly to centralized RPC providers.',
    solution:
      'NullCap embeds @nymproject/mix-fetch (5-hop Sphinx mixnet) into a JSON-RPC proxy (/rpc/bsc-testnet) with RLP anti-drain checks and PII header scrubbing.',
    benefit:
      'MetaMask, dApps, and AI agents gain 1-click network unlinkability (Direct IP ≠ Nym Exit IP) with 0% IP correlation.',
    actionLabel: 'Inspect Nym Route',
    targetTab: 'judge',
  },
  {
    id: 'uc-anomapay',
    icon: <EyeOff size={15} />,
    title: 'Send & receive private payments with 0/5 metadata leaked on BscScan',
    tag: 'AnomaPay ARM',
    problem:
      'Public BEP-20 transfers expose sender, receiver, exact amount, transaction graph, and RPC IP (5/5 exposed) to anyone on BscScan.',
    solution:
      'Official @anomaorg/anoma-app-sdk (Rust-WASM ARM) derives 135-byte CRC32 PayAddresses, single-spend nullifiers, and 2-click QR Private Pay Links.',
    benefit:
      'Everyday users visually compare 5/5 leaked vs 0/5 leaked and receive funds privately without jargon.',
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
      'DAOs and trading teams cannot pay salaries, submit RFQ bids, or match OTC orders on-chain without exposing sensitive numbers to MEV bots.',
    solution:
      'NullCapVault, NullCapDarkPool, and NullCapAegis execute atomic private payroll, anti-MEV sealed auctions, homomorphic midpoint OTC matching, constant-gas Phantom Chaff (exact 531,103 gas), and scoped FHE.allow auditor receipts.',
    benefit:
      'Institutional on-chain confidentiality paired with selective single-receipt disclosure whenever compliance requires proof.',
    actionLabel: 'Open Stealth Lab',
    targetTab: 'stealth',
    sub: { stealth: 'markets' },
  },
  {
    id: 'uc-mcp',
    icon: <Terminal size={15} />,
    title: 'Arm Claude Code, OpenAI Codex, Hermes & any AI agent with 22 live tools',
    tag: 'Universal MCP',
    problem:
      'Users running Claude Code, Codex, Hermes, or Cursor want automated scam detection, wallet revoking, and safe payments directly inside their agent.',
    solution:
      'Spec 2025-03-26 Streamable HTTP + Stdio MCP Server with 22 live tools led by 1-call nullcap_smart_antidrain.',
    benefit:
      'Pick your agent logo, copy once, and your AI protects your wallet automatically.',
    actionLabel: 'Open MCP Hub',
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
  { goal: 'Try NullCap in 30 seconds with zero crypto jargon', option: 'Simple Beginner Mode (3 buttons)', target: 'card', simple: true },
  { goal: 'Check if a website link, wallet, or signature is a scam', option: 'All-in-One Anti-Drain Shield (16 Vectors)', target: 'scan' },
  { goal: 'Give an AI bot an encrypted cUSDT spending limit', option: 'AI Card & Private Vault (ERC-7984)', target: 'card' },
  { goal: 'Connect Claude Code, OpenAI Codex, Hermes, or Cursor', option: 'Universal 1-Click MCP Hub (22 Tools)', target: 'setup', sub: { finance: 'card' } },
  { goal: 'Generate a 135-byte AnomaPay PayAddress or blind OTC match', option: 'Stealth Lab (Dark-Pool, Aegis & AnomaPay)', target: 'stealth', sub: { stealth: 'anomapay' } },
  { goal: 'Verify all 30 live BSC Testnet TXs, Zama KMS & Nym Exit IP', option: 'Zero-Wallet Judge Console (/judge)', target: 'judge' },
];

const GLOSSARY_ITEMS = [
  { term: 'Zama FHE (cUSDT)', plain: 'Encrypted USDT that smart contracts can check while locked — like verifying a safe without opening the door.' },
  { term: 'Nym 5-Hop Mixnet', plain: 'Routes wallet & AI traffic through 5 encrypted relays so websites and RPC nodes never see your home IP.' },
  { term: 'EIP-7702 Drainer', plain: 'A signature trap that hijacks an address to auto-steal future deposits. NullCap blocks it and clears it for $0 gas.' },
  { term: 'AnomaPay PayAddress', plain: 'A 135-byte private receiving address keeping sender, receiver, amount, and history hidden (0/5 leaked).' },
  { term: 'MCP (22 Tools)', plain: 'Universal plug-in protocol so Claude Code, Codex, Hermes & other AI agents can call NullCap directly.' },
  { term: 'Sandbox vs Chain 97', plain: 'Fast playground buttons use a local mirror; Live Chain 97 / KMS / Nym buttons and all 30 BscScan links run live on BNB Testnet.' },
];

const CORE_CONTRACTS = [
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
];

const ECOSYSTEM_CONTRACTS = [
  {
    name: 'Zama FHEVM Coprocessor (Protocol 10001)',
    role: 'Official Zama BNB Testnet Executor · ACL 0x9Adac8... · KMS 0x1F7CAD...',
    address: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08',
    chain: 'BSC Testnet (97)',
    bscScan: 'https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08',
  },
  {
    name: 'AnomaPay ProtocolAdapter',
    role: 'Official Anoma Resource Machine (ARM) BSC adapter via @anomaorg/anoma-app-sdk',
    address: '0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68',
    chain: 'BSC Mainnet (56)',
    bscScan: 'https://bscscan.com/address/0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68',
  },
];

const MCP_GROUPS = [
  {
    title: 'Anti-Drain & Wallet Rescue (6)',
    tools: [
      'nullcap_smart_antidrain — 1-call universal scan + auto-revoke prep',
      'nullcap_check_domain — Homoglyph, Punycode & typosquat detector',
      'nullcap_guard_tx — 16-vector pre-sign firewall (Seaport/Permit2/DAI/Safe)',
      'nullcap_scan_eip7702 — Live 0xef0100 sweeper bytecode check',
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
    a: 'No. You can test SIMPLE MODE, scan phishing links and EIP-7702 sweepers in ANTI-DRAIN, toggle Decrypted vs Encrypted vault views, and inspect all 30 live BSC Testnet BscScan proofs with zero wallet or funds.',
  },
  {
    q: 'Does NullCap ever ask for my seed phrase or main wallet private key?',
    a: 'Never. AI agents only use disposable, encrypted-cap virtual cards — even if an AI gets prompt-injected, your main wallet stays untouched.',
  },
  {
    q: 'How is Instant Sandbox different from Live BSC Testnet Chain 97?',
    a: 'Quick demo buttons mirror NullCapVault branchless logic in sub-second latency so demos never wait 25s per block. All 30 BscScan proofs, Live Zama KMS Decrypt, Nym 5-Hop RPC, and MetaMask Chain 97 run on live networks.',
  },
  {
    q: 'What if my wallet is already drained by an EIP-7702 sweeper and has 0 BNB?',
    a: 'NullCap uses a Sponsored Type-4 (0x04) Rescue Relayer: you sign an authorization clearing delegation to 0x0000...0000 while a sponsor pays the gas so you lose 0 BNB to sweeper bots.',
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
  const [activePage, setActivePage] = useState<DocsPageId>('overview');
  const [quickstartClient, setQuickstartClient] = useState<QuickstartClient>('claude-code');
  const [openUseCases, setOpenUseCases] = useState<Record<string, boolean>>({ 'uc-ai-cap': true });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pageIndex = DOC_PAGES.findIndex((p) => p.id === activePage);
  const currentMeta = DOC_PAGES[pageIndex] || DOC_PAGES[0];
  const prevPage = pageIndex > 0 ? DOC_PAGES[pageIndex - 1] : null;
  const nextPage = pageIndex < DOC_PAGES.length - 1 ? DOC_PAGES[pageIndex + 1] : null;

  const selectPage = (id: DocsPageId) => {
    setActivePage(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollAnchor = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      initial={{ opacity: 0, x: tabDir * 18, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -16, filter: 'blur(3px)' }}
      transition={{ duration: 0.24, ease: FRAMER_EASE }}
      className="rb-docs-shell"
    >
      {/* Column 1: Left Sidebar Page Navigation (Switches Focused Single Page) */}
      <aside className="rb-docs-sidebar" aria-label="Documentation Pages">
        <div className="rb-docs-sidebar-sticky">
          <div className="flex items-center justify-between gap-2 mb-4 px-2">
            <div className="flex items-center gap-2">
              <BookOpen size={14} style={{ color: 'var(--blue-fg)' }} />
              <span className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--ink)]">
                NullCap Docs
              </span>
            </div>
            <a
              href="https://github.com/oxbfnohom/nullcap"
              target="_blank"
              rel="noreferrer"
              aria-label="Open GitHub Repository"
              title="github.com/oxbfnohom/nullcap"
              className="rb-icon-circle"
            >
              <GitHubIcon size={14} />
            </a>
          </div>

          <nav className="space-y-4">
            {SIDEBAR_GROUPS.map((groupName) => (
              <div key={groupName} className="space-y-1">
                <div className="px-2.5 font-mono text-[0.64rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                  {groupName}
                </div>
                {DOC_PAGES.filter((p) => p.group === groupName).map((page) => {
                  const active = activePage === page.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => selectPage(page.id)}
                      className={`rb-docs-nav-item ${active ? 'active' : ''}`}
                    >
                      {page.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
      </aside>

      {/* Column 2: Focused Single Documentation Page (Never Stacked Long Wall!) */}
      <article className="rb-docs-main">
        <AnimatePresence mode="wait">
          <motion.div
            key={`doc-page-${activePage}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: FRAMER_EASE }}
            className="space-y-6"
          >
            {/* PAGE 1: OVERVIEW */}
            {activePage === 'overview' && (
              <>
                <header id="ov-intro" className="space-y-3 pb-5 border-b border-[var(--border-color)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                      {currentMeta.eyebrow}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="pill pill-lime"
                        style={{ padding: '4px 11px', fontSize: '0.72rem' }}
                        onClick={onStartTour}
                      >
                        <Compass size={12} /> Interactive Guide
                      </button>
                      <a
                        href="https://github.com/oxbfnohom/nullcap"
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open NullCap GitHub repository"
                        title="github.com/oxbfnohom/nullcap"
                        className="rb-icon-circle"
                      >
                        <GitHubIcon size={15} />
                      </a>
                    </div>
                  </div>

                  <h1 className="m-0 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
                    NullCap Overview
                  </h1>

                  <p className="m-0 text-sm sm:text-[0.97rem] text-[var(--ink-muted)] leading-relaxed">
                    <strong>NullCap</strong> is a full-stack privacy and anti-drain protection layer for wallets and autonomous AI agents on{' '}
                    <strong>BNB Chain</strong>. It unites encrypted on-chain spending caps (<strong>Zama FHEVM</strong>),
                    5-hop IP privacy (<strong>Nym Mixnet</strong>), zero-leak receiving addresses (<strong>Official AnomaPay ARM</strong>),
                    and a 16-vector phishing &amp; EIP-7702 rescue firewall.
                  </p>
                </header>

                <section id="ov-benefits" className="space-y-3">
                  <h2 className="m-0 text-lg font-bold text-[var(--ink)]">Why people use NullCap</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="brut-soft space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink)]">
                        <CreditCard size={15} style={{ color: 'var(--blue-fg)' }} />
                        Safe AI Spending
                      </div>
                      <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                        Give AI bots a virtual card with an invisible Zama FHE cap — a $50 prompt hijack settles <strong>$0.00</strong> silently.
                      </p>
                    </div>
                    <div className="brut-soft space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink)]">
                        <ShieldCheck size={15} style={{ color: 'var(--green-fg)' }} />
                        Stop Scams &amp; Drainers
                      </div>
                      <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                        Blocks fake homoglyph sites, Permit2, Seaport $0 traps, and rescues EIP-7702 sweepers at <strong>$0 gas</strong>.
                      </p>
                    </div>
                    <div className="brut-soft space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ink)]">
                        <EyeOff size={15} style={{ color: 'var(--orange-fg)' }} />
                        Hide Balance &amp; IP
                      </div>
                      <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">
                        5-hop Nym Mixnet hides your IP while ERC-7984 &amp; AnomaPay hide balances so strangers see <strong>0/5</strong> details.
                      </p>
                    </div>
                  </div>
                </section>

                <div id="ov-try" role="note" className="rb-docs-callout info">
                  <Info size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--blue-fg)' }} />
                  <div className="text-xs sm:text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink)]">Zero wallet required to start:</strong> Click{' '}
                    <button type="button" className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0" onClick={onStartTour}>
                      Interactive Guide
                    </button>{' '}
                    for a live 5-step guided tour, or open{' '}
                    <button type="button" className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0" onClick={onOpenSimpleMode}>
                      Simple Mode
                    </button>{' '}
                    for a 3-button zero-jargon playground.
                  </div>
                </div>
              </>
            )}

            {/* PAGE 2: GET STARTED */}
            {activePage === 'quickstart' && (
              <>
                <header id="qs-install" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                    {currentMeta.eyebrow}
                  </span>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">Get started</h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Connect NullCap to your AI agent in one copy-paste command, or clone and run the entire full-stack locally.
                  </p>
                </header>

                <div className="space-y-3">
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
                                : 'Clone, test (87/87) & launch locally'}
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
                </div>

                <div id="qs-cloud" role="note" className="rb-docs-callout tip">
                  <Lightbulb size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--green-fg)' }} />
                  <div className="text-xs sm:text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink)]">Prefer visual 1-click copy &amp; live MCP ping?</strong> Open{' '}
                    <button
                      type="button"
                      className="underline font-semibold text-[var(--ink)] cursor-pointer bg-transparent border-0 p-0"
                      onClick={() => onNavigateTab('setup', { finance: 'card' })}
                    >
                      FINANCE &amp; MCP → Universal MCP Hub
                    </button>{' '}
                    or deploy your own cloud backend in 1 click via{' '}
                    <a
                      href="https://render.com/deploy?repo=https://github.com/oxbfnohom/nullcap"
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-semibold text-[var(--ink)]"
                    >
                      Render Blueprint ↗
                    </a>
                    .
                  </div>
                </div>
              </>
            )}

            {/* PAGE 3: USE CASES SOLVED */}
            {activePage === 'use-cases' && (
              <>
                <header id="uc-list" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                    {currentMeta.eyebrow}
                  </span>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    Use cases NullCap solves
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Expand any real-world Web3 problem below to see how NullCap solves it and jump straight into the live tool.
                  </p>
                </header>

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
                            <div className="mt-3 pt-2.5 border-t border-[var(--border-color)] flex justify-end">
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
              </>
            )}

            {/* PAGE 4: USE NULLCAP EVERYWHERE + GLOSSARY */}
            {activePage === 'everywhere' && (
              <>
                <header id="ev-matrix" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                    {currentMeta.eyebrow}
                  </span>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    Use NullCap everywhere
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Match what you want to accomplish right now with the fastest feature inside NullCap.
                  </p>
                </header>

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

                <section id="ev-glossary" className="space-y-3 pt-2">
                  <h2 className="m-0 text-lg font-bold text-[var(--ink)]">Plain-English glossary</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {GLOSSARY_ITEMS.map((item) => (
                      <div key={item.term} className="brut-soft space-y-1">
                        <div className="font-mono text-xs font-bold text-[var(--ink)]">{item.term}</div>
                        <p className="m-0 text-xs text-[var(--ink-muted)] leading-relaxed">{item.plain}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* PAGE 5: 4-LAYER PRIVACY STACK */}
            {activePage === 'architecture' && (
              <>
                <header id="ar-diagram" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                      {currentMeta.eyebrow}
                    </span>
                    <span className="badge-inline lime">87/87 TESTS · 30 LIVE TXS</span>
                  </div>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    4-Layer privacy &amp; security stack
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Every agent call and wallet action is protected end-to-end across metadata, network, intent, and on-chain ciphertext layers.
                  </p>
                </header>

                <div className="rounded-xl border border-[var(--border-color)] bg-[#07090d] p-2 overflow-hidden">
                  <img
                    src="/architecture.svg"
                    alt="NullCap v2.1.0 Full-Stack Privacy and Anti-Drain Architecture"
                    className="w-full h-auto block rounded-lg"
                  />
                </div>

                <section id="ar-layers" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="brut-soft space-y-1">
                    <div className="font-mono text-xs font-bold text-[var(--ink)]">1. PII &amp; Header Scrubber</div>
                    <p className="m-0 text-xs text-[var(--ink-muted)]">Strips emails, private keys, API secrets &amp; headers before requests leave your agent.</p>
                  </div>
                  <div className="brut-soft space-y-1">
                    <div className="font-mono text-xs font-bold text-[var(--ink)]">2. 16-Vector Guard + Nym 5-Hop</div>
                    <p className="m-0 text-xs text-[var(--ink-muted)]">Blocks homoglyphs, EIP-7702 &amp; Seaport $0, then routes RPC traffic over 5-hop Sphinx relays.</p>
                  </div>
                  <div className="brut-soft space-y-1">
                    <div className="font-mono text-xs font-bold text-[var(--ink)]">3. Official AnomaPay ARM</div>
                    <p className="m-0 text-xs text-[var(--ink-muted)]">Derives 135B CRC32 PayAddresses &amp; Rust-WASM single-spend nullifiers for 0/5 metadata leakage.</p>
                  </div>
                  <div className="brut-soft space-y-1">
                    <div className="font-mono text-xs font-bold text-[var(--ink)]">4. Zama FHEVM (Chain 97)</div>
                    <p className="m-0 text-xs text-[var(--ink-muted)]">Enforces encrypted euint64 caps, constant-gas Phantom Chaff &amp; scoped FHE.allow auditor views.</p>
                  </div>
                </section>

                <div id="ar-model" role="note" className="rb-docs-callout info">
                  <Info size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--blue-fg)' }} />
                  <div className="text-xs leading-relaxed text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink)]">Execution transparency:</strong> Fast playground buttons mirror NullCapVault locally for instant UX; all 30 BscScan proofs, Live Zama KMS Decrypt, Nym 5-Hop RPC, and MetaMask Chain 97 execute on live networks.
                  </div>
                </div>
              </>
            )}

            {/* PAGE 6: VERIFIED CONTRACTS */}
            {activePage === 'contracts' && (
              <>
                <header id="ct-core" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                      {currentMeta.eyebrow}
                    </span>
                    <span className="badge-inline blue">4/4 SOURCIFY EXACT_MATCH</span>
                  </div>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    Verified smart contracts
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Independently inspect bytecode, source code, and 30 confirmed transactions on BscScan and Sourcify.
                  </p>
                </header>

                <div className="space-y-2">
                  {CORE_CONTRACTS.map((c) => (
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
                            {copiedKey === c.address ? <Check size={11} style={{ color: 'var(--green-fg)' }} /> : <Copy size={11} />}
                            {copiedKey === c.address ? 'Copied' : 'Copy'}
                          </button>
                          <a href={c.bscScan} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: 'none', padding: '3px 9px', fontSize: '0.68rem' }}>
                            BscScan <ExternalLink size={11} />
                          </a>
                          <a href={c.sourcify} target="_blank" rel="noreferrer" className="pill pill-lime" style={{ textDecoration: 'none', padding: '3px 9px', fontSize: '0.68rem' }}>
                            Sourcify <ExternalLink size={11} />
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <section id="ct-ecosystem" className="space-y-2 pt-2">
                  <h2 className="m-0 text-base font-bold text-[var(--ink)]">Official Zama &amp; AnomaPay endpoints</h2>
                  {ECOSYSTEM_CONTRACTS.map((c) => (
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
                        <a href={c.bscScan} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: 'none', padding: '3px 9px', fontSize: '0.68rem' }}>
                          BscScan <ExternalLink size={11} />
                        </a>
                      </div>
                    </div>
                  ))}
                </section>
              </>
            )}

            {/* PAGE 7: 22-TOOL MCP SERVER */}
            {activePage === 'mcp' && (
              <>
                <header id="mc-tools" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                      {currentMeta.eyebrow}
                    </span>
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
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    22-Tool MCP server reference
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Spec <code>2025-03-26</code> compliant Streamable HTTP + Stdio server for Claude Code, OpenAI Codex, Hermes, and any MCP client.
                  </p>
                </header>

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

                <div id="mc-spec" role="note" className="rb-docs-callout tip">
                  <Lightbulb size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--green-fg)' }} />
                  <div className="text-xs leading-relaxed text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink)]">1-Call Auto-Scan &amp; Revoke:</strong> Start with <code>nullcap_smart_antidrain</code> — pass any URL, wallet address, or transaction and optionally set <code>autoRevoke: true</code> to prepare ready-to-sign revoke transactions automatically.
                  </div>
                </div>
              </>
            )}

            {/* PAGE 8: FAQ & CHROME EXTENSION */}
            {activePage === 'faq' && (
              <>
                <header id="fq-qa" className="space-y-2 pb-4 border-b border-[var(--border-color)]">
                  <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest" style={{ color: 'var(--blue-fg)' }}>
                    {currentMeta.eyebrow}
                  </span>
                  <h1 className="m-0 text-3xl font-bold tracking-tight text-[var(--ink)]">
                    FAQ &amp; browser extension
                  </h1>
                  <p className="m-0 text-sm text-[var(--ink-muted)]">
                    Quick answers for new users and 3-step installation for automatic MetaMask / Rabby protection.
                  </p>
                </header>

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

                <section id="fq-ext" className="brut-soft space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-[var(--ink)]">Chrome / Brave / Edge MV3 Extension</strong>
                    <span className="badge-inline lime">8/8 CHECKS PASS</span>
                  </div>
                  <ol className="m-0 pl-5 space-y-1 text-xs text-[var(--ink-muted)] leading-relaxed">
                    <li>Clone <code>github.com/oxbfnohom/nullcap</code> locally.</li>
                    <li>Open <code>chrome://extensions</code> and enable <strong>Developer mode</strong>.</li>
                    <li>Click <strong>Load unpacked</strong> and select the <code>./extension/</code> folder.</li>
                  </ol>
                </section>
              </>
            )}

            {/* Clean Previous / Next Page Pagination (exact Claude Code Docs footer pattern) */}
            <nav
              aria-label="Documentation pagination"
              className="flex flex-wrap items-center justify-between gap-3 pt-5 mt-6 border-t border-[var(--border-color)]"
            >
              {prevPage ? (
                <button
                  type="button"
                  onClick={() => selectPage(prevPage.id)}
                  className="rb-docs-pager-btn"
                >
                  <ArrowLeft size={13} />
                  <span>
                    <span className="block font-mono text-[0.6rem] uppercase text-[var(--ink-subtle)]">Previous</span>
                    <span className="font-semibold text-xs text-[var(--ink)]">{prevPage.label}</span>
                  </span>
                </button>
              ) : (
                <span />
              )}

              {nextPage ? (
                <button
                  type="button"
                  onClick={() => selectPage(nextPage.id)}
                  className="rb-docs-pager-btn text-right ml-auto"
                >
                  <span>
                    <span className="block font-mono text-[0.6rem] uppercase text-[var(--ink-subtle)]">Next</span>
                    <span className="font-semibold text-xs text-[var(--ink)]">{nextPage.label}</span>
                  </span>
                  <ArrowRight size={13} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => selectPage('overview')}
                  className="rb-docs-pager-btn text-right ml-auto"
                >
                  <span>
                    <span className="block font-mono text-[0.6rem] uppercase text-[var(--ink-subtle)]">Restart</span>
                    <span className="font-semibold text-xs text-[var(--ink)]">Overview</span>
                  </span>
                  <ArrowRight size={13} />
                </button>
              )}
            </nav>
          </motion.div>
        </AnimatePresence>
      </article>

      {/* Column 3: Dynamic "On This Page" TOC (Shows ONLY Subsections of Active Page!) */}
      <aside className="rb-docs-toc" aria-label="On this page">
        <div className="rb-docs-sidebar-sticky space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
            <Code2 size={12} />
            On this page
          </div>
          <div className="space-y-1 border-l border-[var(--border-color)] pl-3">
            {currentMeta.toc.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollAnchor(item.id)}
                className="block w-full text-left text-xs py-1 text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer bg-transparent border-0"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </motion.section>
  );
}
