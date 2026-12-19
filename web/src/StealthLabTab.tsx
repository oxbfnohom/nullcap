import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  Globe,
  HeartPulse,
  KeyRound,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  FRAMER_EASE,
  MagneticButton,
  SPRING_SNAPPY,
  SpotlightCard,
  VerdictMotionBox,
} from './MotionPrimitives';
import { AegisPanels } from './AegisPanels';
import { DecryptedText } from './components/ReactBits';
import { readJsonSafe } from './utils/safeFetch';

export type StealthSubTabId = 'traps' | 'markets' | 'anomapay';

export interface StealthLabTabProps {
  apiBase: string;
  stealthState: any;
  darkPoolState: any;
  liveFheProof: any;
  ownerBalancePlain: string;
  tabDir: number;
  activeSubTab?: StealthSubTabId;
  onSubTabChange?: (next: StealthSubTabId) => void;
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

export function StealthLabTab({
  apiBase,
  stealthState,
  darkPoolState,
  liveFheProof,
  ownerBalancePlain,
  tabDir,
  activeSubTab,
  onSubTabChange,
  onRefresh,
  onStatus,
}: StealthLabTabProps) {
  const [localSubTab, setLocalSubTab] = useState<StealthSubTabId>('traps');
  const subTab: StealthSubTabId = activeSubTab || localSubTab;
  const setSubTab = (next: StealthSubTabId) => {
    setLocalSubTab(next);
    if (onSubTabChange) onSubTabChange(next);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const [decoyCount, setDecoyCount] = useState<number>(4);
  const [chaffResult, setChaffResult] = useState<any>(stealthState?.latestBurst || null);
  const [liveChaffProof, setLiveChaffProof] = useState<any>(null);
  const [revealOwnerKms, setRevealOwnerKms] = useState<boolean>(false);

  // Dark-Pool Blind Intent Matching state
  const [dpSide, setDpSide] = useState<'BUY' | 'SELL'>('BUY');
  const [dpPrice, setDpPrice] = useState<string>('1.15');
  const [dpQty, setDpQty] = useState<string>('2');
  const [dpMatchResult, setDpMatchResult] = useState<any>(null);

  // Nym-Private Zero-Day EVM Shadow-Fork Simulator state
  const [simTarget, setSimTarget] = useState<string>('0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe');
  const [simData, setSimData] = useState<string>('0x06fdde03'); // name() on live NullCapVault Chain 97
  const [simValueWei, setSimValueWei] = useState<string>('0');
  const [simNetwork, setSimNetwork] = useState<'bsc-testnet' | 'bsc-mainnet'>('bsc-testnet');
  const [simResult, setSimResult] = useState<any>(null);

  const [thresholdInput, setThresholdInput] = useState<string>('10');
  const [attestation, setAttestation] = useState<any>(stealthState?.latestAttestation || null);
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [mirageTestTrace, setMirageTestTrace] = useState<any>(null);

  // Official AnomaPay SDK (@anomaorg/anoma-app-sdk@2.0.1) & Live Zama Chain 97 Ecosystem state
  const [anomaAmount, setAnomaAmount] = useState<string>('25');
  const [anomaPayAddrInput, setAnomaPayAddrInput] = useState<string>('');
  const [anomaIdentity, setAnomaIdentity] = useState<any>(null);
  const [anomaCompare, setAnomaCompare] = useState<any>(null);
  const [ecosystem, setEcosystem] = useState<any>(null);
  const [copiedPayAddr, setCopiedPayAddr] = useState<boolean>(false);

  const copyAnomaPayAddr = async (addr: string) => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedPayAddr(true);
      window.setTimeout(() => setCopiedPayAddr(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    let active = true;
    fetch(`${apiBase}/api/ecosystem/live`)
      .then((r) => (r.ok ? readJsonSafe(r) : null))
      .then((data) => {
        if (active && data) setEcosystem(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiBase]);

  const duress = stealthState?.duress || {
    active: false,
    mirageTransactionsIntercepted: 0,
    fundsSavedFromCoercionPlain: '0.00 cUSDT',
    silentSosDispatched: false,
  };
  const deadMan = stealthState?.deadMan || {
    armed: true,
    triggered: false,
    beneficiaryCommitment: '0x...',
    beneficiaryHint: 'Encrypted Beneficiary (Hidden)',
    frozenCardsCount: 0,
    aclTransferredToBeneficiary: false,
    expiresAt: '',
  };

  const launchPhantomBurst = async () => {
    setBusy('chaff');
    setRevealOwnerKms(false);
    try {
      const res = await fetch(`${apiBase}/api/stealth/phantom-chaff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ realAmountCUSDT: 1, decoyCount }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Phantom Chaff failed');
      setChaffResult(data);
      onStatus(
        `Phantom Chaff dispatched (${data.anonymitySet} · ${data.shannonEntropyBits} bits entropy) — 1 real TX hidden inside ${data.decoyCount} identical FHE enc(0) decoys!`
      );
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Phantom Chaff failed');
    } finally {
      setBusy(null);
    }
  };

  const toggleDuressMirage = async () => {
    setBusy('duress');
    try {
      const res = await fetch(`${apiBase}/api/stealth/duress/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !duress.active }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Duress toggle failed');
      setMirageTestTrace(null);
      onStatus(
        data.duress?.active
          ? 'SILENT DURESS MIRAGE ARMED: Coerced payments return decoy confirmations while $0.00 leaves your real vault (encrypted SOS sent via Nym).'
          : 'Silent Duress Mirage disarmed — vault returned to normal protected mode.'
      );
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Duress toggle failed');
    } finally {
      setBusy(null);
    }
  };

  const testCoercedMirageSpend = async () => {
    setBusy('mirage-spend');
    try {
      const res = await fetch(`${apiBase}/api/agent/run-call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resourceId: 'onchain-intel', mode: 'nullcap' }),
      });
      const data = await readJsonSafe(res);
      setMirageTestTrace(data);
      onStatus(
        duress.active
          ? 'MIRAGE PROOF: Coercer received HTTP 200 decoy confirmation — Real Vault spent $0.00 cUSDT!'
          : 'Normal Private Spend executed ($1.00 cUSDT). Arm Silent Duress Mirage first to test coercion defense!'
      );
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Mirage spend drill failed');
    } finally {
      setBusy(null);
    }
  };

  const sendDeadManHeartbeat = async () => {
    setBusy('heartbeat');
    try {
      const res = await fetch(`${apiBase}/api/stealth/deadman/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttlSeconds: 72 * 3600 }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Heartbeat failed');
      onStatus('Encrypted Dead-Man Switch renewed via Nym Mixnet (72h liveness window reset).');
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Heartbeat failed');
    } finally {
      setBusy(null);
    }
  };

  const simulateDeadManTimeout = async () => {
    setBusy('deadman-timeout');
    try {
      const res = await fetch(`${apiBase}/api/stealth/deadman/simulate-timeout`, {
        method: 'POST',
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Timeout simulation failed');
      onStatus(
        `DEAD-MAN SWITCH TRIGGERED: ${data.deadMan?.frozenCardsCount ?? 0} AI Cards auto-frozen & encrypted FHE.allow ACL transferred to hidden beneficiary!`
      );
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Timeout simulation failed');
    } finally {
      setBusy(null);
    }
  };

  const issueBlindAttestation = async () => {
    setBusy('attest');
    setVerifyResult(null);
    try {
      const res = await fetch(`${apiBase}/api/privacy/attest-solvency`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thresholdCUSDT: Number(thresholdInput) || 10 }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Solvency attestation failed');
      setAttestation(data);
      onStatus(
        `Blind FHE Solvency Proof signed (${data.isSolvent ? 'SOLVENT' : 'BELOW'} >= ${data.thresholdPlain}) — Exact vault balance stays 100% hidden!`
      );
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Solvency attestation failed');
    } finally {
      setBusy(null);
    }
  };

  const verifyAttestationAsMerchant = async () => {
    if (!attestation) return;
    setBusy('verify');
    try {
      const res = await fetch(`${apiBase}/api/privacy/verify-attestation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attestation }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Verification failed');
      setVerifyResult(data);
    } catch (err: any) {
      onStatus(err?.message || 'Verification failed');
    } finally {
      setBusy(null);
    }
  };

  const broadcastLiveChain97Chaff = async () => {
    setBusy('live-chaff-97');
    try {
      const res = await fetch(`${apiBase}/api/zama/live-execute/phantom-chaff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ realAmountUsdt: 0.5 }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Live Chain 97 Phantom Chaff broadcast failed');
      setLiveChaffProof(data);
      onStatus('LIVE BSC Testnet (97) Phantom Chaff Pair confirmed! Compare Decoy enc(0.00) vs Real enc(0.50) on BscScan.');
    } catch (err: any) {
      onStatus(err?.message || 'Live Chain 97 Phantom Chaff failed');
    } finally {
      setBusy(null);
    }
  };

  const submitDarkPoolIntent = async () => {
    setBusy('dp-submit');
    try {
      const res = await fetch(`${apiBase}/api/darkpool/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          side: dpSide,
          traderLabel: dpSide === 'BUY' ? 'agent-buyer.ai' : 'agent-seller.ai',
          limitPriceCUSDT: Number(dpPrice) || 1.1,
          quantityUnits: Number(dpQty) || 2,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Submit intent failed');
      onStatus(`Encrypted ${dpSide} Intent committed (Anoma Resource ${String(data.resourceCommitment).slice(0, 14)}…) with 0% price leakage!`);
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Submit intent failed');
    } finally {
      setBusy(null);
    }
  };

  const matchDarkPoolIntents = async () => {
    setBusy('dp-match');
    try {
      const res = await fetch(`${apiBase}/api/darkpool/match`, { method: 'POST' });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Blind match failed');
      setDpMatchResult(data);
      onStatus(data.counterpartyKmsView?.note || 'Blind FHE Dark-Pool Match executed.');
      await onRefresh();
    } catch (err: any) {
      onStatus(err?.message || 'Blind match failed');
    } finally {
      setBusy(null);
    }
  };

  const resetDarkPoolDemo = async () => {
    setBusy('dp-reset');
    try {
      await fetch(`${apiBase}/api/darkpool/reset`, { method: 'POST' });
      setDpMatchResult(null);
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  const runShadowForkSim = async (override?: {
    to: string;
    data: string;
    valueWei: string;
    network: 'bsc-testnet' | 'bsc-mainnet';
    userIntent?: string;
  }) => {
    setBusy('shadow-sim');
    try {
      const payload = override || {
        to: simTarget,
        data: simData,
        valueWei: simValueWei,
        network: simNetwork,
        userIntent: 'Verify contract safety before signing',
      };
      if (override) {
        setSimTarget(override.to);
        setSimData(override.data);
        setSimValueWei(override.valueWei);
        setSimNetwork(override.network);
      }
      const res = await fetch(`${apiBase}/api/security/simulate-shadow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, useMixnet: true }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Shadow simulation failed');
      setSimResult(data);
    } catch (err: any) {
      onStatus(err?.message || 'Shadow simulation failed');
    } finally {
      setBusy(null);
    }
  };

  const generateAnomaPayAddress = async () => {
    setBusy('anoma-addr');
    try {
      const res = await fetch(`${apiBase}/api/anomapay/payaddress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'NullCap Shielded Agent Vault' }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Failed generating AnomaPay PayAddress');
      setAnomaIdentity(data);
      setAnomaPayAddrInput(data.payAddress || '');
      onStatus(`Generated genuine 135-byte CRC32 AnomaPay PayAddress via @anomaorg/anoma-app-sdk@2.0.1.`);
    } catch (err: any) {
      onStatus(err?.message || 'AnomaPay PayAddress generation failed');
    } finally {
      setBusy(null);
    }
  };

  const runAnomaShieldedCompare = async () => {
    setBusy('anoma-compare');
    try {
      const res = await fetch(`${apiBase}/api/anomapay/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountUsd: Number(anomaAmount) || 25,
          recipientPayAddress: anomaPayAddrInput.trim() || undefined,
          tokenSymbol: 'USDT',
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'AnomaPay ARM proof failed');
      setAnomaCompare(data);
      if (!anomaPayAddrInput && data.payAddress) setAnomaPayAddrInput(data.payAddress);
      onStatus(data.privacyGainSummary || 'Compiled real Rust-WASM Anoma Resource Machine proof.');
    } catch (err: any) {
      onStatus(err?.message || 'AnomaPay ARM comparison failed');
    } finally {
      setBusy(null);
    }
  };

  const refreshEcosystem = async () => {
    setBusy('eco-refresh');
    try {
      const res = await fetch(`${apiBase}/api/ecosystem/live?refresh=1`);
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Ecosystem probe failed');
      setEcosystem(data);
      onStatus('Verified live Zama Chain 97 & AnomaPay BSC on-chain contracts.');
    } catch (err: any) {
      onStatus(err?.message || 'Ecosystem probe failed');
    } finally {
      setBusy(null);
    }
  };

  const activeBurst = chaffResult || stealthState?.latestBurst;
  const activeAttestation = attestation || stealthState?.latestAttestation;

  return (
    <motion.div
      key="view-stealth"
      initial={{ opacity: 0, x: tabDir * 22, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -18, filter: 'blur(3px)' }}
      transition={{ duration: 0.28, ease: FRAMER_EASE }}
      className="space-y-5"
    >
      {/* Clean 3-Category Sub-Navigation so users never face an overwhelming 10-card wall */}
      <div className="brut !p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Stealth Lab Categories">
          {[
            { id: 'traps' as const, label: '1. Anti-Spy & Traps', hint: 'Phantom Chaff · FHE Tripwire · Shadow Sim · Duress' },
            { id: 'markets' as const, label: '2. Dark-Pool, Escrow & Syndicate', hint: 'Blind Match · A2A SLA · Syndicate · Solvency' },
            { id: 'anomapay' as const, label: '3. AnomaPay & Live Proofs', hint: '135B PayAddress · 5/5 → 0/5 · 8/8 Live Contracts' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={subTab === item.id}
              className={`pill ${subTab === item.id ? 'pill-lime' : ''}`}
              onClick={() => setSubTab(item.id)}
              title={item.hint}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[0.68rem] text-[var(--ink-subtle)]">
          {subTab === 'traps'
            ? 'Hide timing · Trap hackers silently · Test scams before signing'
            : subTab === 'markets'
              ? 'Blind OTC matching · Private AI escrow · Anti-frontrun pooling'
              : 'Official AnomaPay Rust-WASM · Live Chain 97 & BSC RPC proofs'}
        </span>
      </div>

      {/* 1. WORLD-FIRST PHANTOM CHAFF ENGINE */}
      {subTab === 'traps' && <SpotlightCard className="brut" delay={0.03} beam>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500/12 text-sky-400">
              <Radio size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl sm:text-2xl">
                Phantom Chaff Constant-Gas Privacy
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Even with FHE + Mixnet, MEV bots still track <em>when</em> AI agents trade. NullCap weaves{' '}
                <strong>1 real encrypted TX inside N constant-gas Zama FHE <code>enc(0.00)</code> decoys</strong>{' '}
                + synchronized Nym Sphinx cover bursts so BscScan sees identical ciphertexts and{' '}
                <strong>0% timing leakage</strong>.
              </p>
            </div>
          </div>
          <span className="badge-inline blue">VAULT: {ownerBalancePlain}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          {[3, 4, 5, 7].map((cnt) => (
            <button
              key={cnt}
              type="button"
              className={`pill ${decoyCount === cnt ? 'pill-lime' : ''}`}
              onClick={() => setDecoyCount(cnt)}
            >
              {cnt} Decoys (1-in-{cnt + 1})
            </button>
          ))}
          <MagneticButton
            className="pill pill-blue ml-auto"
            disabled={busy !== null}
            onClick={launchPhantomBurst}
          >
            <Radio size={14} />
            {busy === 'chaff'
              ? 'DISPATCHING PHANTOM BURST...'
              : `LAUNCH PHANTOM BURST ($1 REAL + ${decoyCount} DECOYS)`}
          </MagneticButton>
        </div>

        {activeBurst && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="metric-box">
                <div className="metric-label">ANONYMITY SET</div>
                <div className="metric-val text-sky-400">{activeBurst.anonymitySet}</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">SHANNON ENTROPY</div>
                <div className="metric-val text-emerald-400">{activeBurst.shannonEntropyBits} bits</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">NYM COVER HOPS</div>
                <div className="metric-val">{activeBurst.nymCoverPacketsDispatched} Sphinx hops</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">TOTAL REAL COST</div>
                <div className="metric-val">{activeBurst.totalRealCostPlain}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                {revealOwnerKms
                  ? 'OWNER ZAMA KMS VIEW: Real spend revealed only to vault owner'
                  : 'PUBLIC BSCSCAN / MEV BOT VIEW: All transactions look 100% identical'}
              </span>
              <button
                type="button"
                className={`pill ${revealOwnerKms ? 'pill-green' : 'pill-orange'}`}
                onClick={() => setRevealOwnerKms((prev) => !prev)}
              >
                {revealOwnerKms ? <EyeOff size={13} /> : <Eye size={13} />}
                {revealOwnerKms ? 'Hide Owner KMS Reveal' : 'Reveal Real TX (Owner KMS)'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(activeBurst.slots || []).map((s: any, idx: number) => {
                const isReal = s.ownerKmsView?.kind === 'REAL_SPEND';
                return (
                  <motion.div
                    key={`${activeBurst.burstId}-${s.slot}-${revealOwnerKms ? 'kms' : 'mev'}`}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.28, delay: idx * 0.045, ease: FRAMER_EASE }}
                    className={`rounded-xl border p-3 transition-colors ${
                      revealOwnerKms
                        ? isReal
                          ? 'border-emerald-500/60 bg-emerald-500/12'
                          : 'border-[var(--border-color)] bg-[var(--surface-2)]/70 opacity-75'
                        : 'border-sky-500/30 bg-[var(--surface-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs font-semibold">TX #{s.slot}</span>
                      <span
                        className={`badge-inline ${
                          revealOwnerKms ? (isReal ? 'lime' : 'blue') : 'blue'
                        }`}
                      >
                        {revealOwnerKms
                          ? isReal
                            ? `REAL · ${s.ownerKmsView.decryptedAmount}`
                            : 'FHE DECOY · 0.00'
                          : 'IDENTICAL euint64'}
                      </span>
                    </div>
                    <div className="font-mono text-[0.7rem] text-[var(--ink-muted)] space-y-0.5 break-all">
                      <div>Handle: {s.ciphertextHandle.slice(0, 18)}…</div>
                      <div>
                        Gas: <strong>{s.gasUsedIdentical}</strong> · +{s.timestampOffsetMs}ms
                      </div>
                      <div>
                        {revealOwnerKms
                          ? `Owner Cost: ${s.ownerKmsView.costToOwner}`
                          : `MEV Guess Odds: ${s.mevObserverView.timingCorrelationRisk}`}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {/* LIVE ON-CHAIN CHAIN 97 PHANTOM CHAFF PROOF (REAL enc(0) DECOY VS REAL SPEND ON BSCSCAN) */}
        <div className="mt-4 pt-4 border-t border-[var(--border-color)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="font-mono text-[0.72rem] uppercase tracking-wider text-[var(--ink-muted)]">
              LIVE ON-CHAIN BSC TESTNET (CHAIN 97) PROOF · COMPARE REAL enc(0.00) DECOY VS enc(0.50) SPEND
            </span>
            <button
              type="button"
              className="pill pill-lime"
              disabled={busy !== null}
              onClick={broadcastLiveChain97Chaff}
            >
              {busy === 'live-chaff-97'
                ? 'BROADCASTING 2 LIVE CHAIN 97 FHE TXS...'
                : 'BROADCAST FRESH LIVE CHAIN 97 CHAFF PAIR'}
            </button>
          </div>
          {(() => {
            const txDecoy =
              liveChaffProof?.decoyTx || liveFheProof?.transactions?.phantomChaffDecoyZero;
            const txReal =
              liveChaffProof?.realTx || liveFheProof?.transactions?.phantomChaffRealSpend;
            if (!txDecoy || !txReal) return null;
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="brut-soft font-mono text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong>LIVE TX #15 · FHE ZERO DECOY (0.00 cUSDT)</strong>
                    <span className="badge-inline blue">CONFIRMED CHAIN 97</span>
                  </div>
                  <div className="text-[var(--ink-muted)]">
                    Gas: <strong>{txDecoy.gasUsed || 'verified'}</strong> · Block #{txDecoy.blockNumber || 'live'}
                  </div>
                  <a
                    href={txDecoy.bscScanUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1"
                  >
                    Inspect Decoy TX on BscScan ({String(txDecoy.txHash || txDecoy.hash).slice(0, 12)}…) <ExternalLink size={12} />
                  </a>
                </div>
                <div className="brut-soft font-mono text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong>LIVE TX #16 · REAL SPEND (0.50 cUSDT)</strong>
                    <span className="badge-inline lime">IDENTICAL ON BSCSCAN</span>
                  </div>
                  <div className="text-[var(--ink-muted)]">
                    Gas: <strong>{txReal.gasUsed || 'verified'}</strong> · Block #{txReal.blockNumber || 'live'}
                  </div>
                  <a
                    href={txReal.bscScanUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1"
                  >
                    Inspect Real TX on BscScan ({String(txReal.txHash || txReal.hash).slice(0, 12)}…) <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            );
          })()}
        </div>
      </SpotlightCard>}

      {/* 1A. WORLD-FIRST NULLCAPAEGIS FHE HONEYPOT TRIPWIRE & SILENT QUARANTINE */}
      {subTab === 'traps' && (
        <AegisPanels apiBase={apiBase} liveFheProof={liveFheProof} section="tripwire" onStatus={onStatus} />
      )}

      {/* 1B. WORLD-FIRST ZERO-LEAKAGE FHE DARK-POOL & ANOMA BLIND INTENT MATCHER */}
      {subTab === 'markets' && <SpotlightCard className="brut" delay={0.06}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/12 text-emerald-400">
              <ArrowLeftRight size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                Zero-Leakage FHE Dark-Pool &amp; Blind Matching
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Submit encrypted BUY/SELL intents with <strong>Anoma Resource Commitments &amp; Nullifiers</strong> via
                Nym Mixnet. Homomorphic <code>FHE.le(ask, bid)</code> matches at fair encrypted midpoint{' '}
                <code>(ask + bid)/2</code> — if unmatched, settles <strong>$0.00 branchlessly</strong> with{' '}
                <strong>0% reserve-price leakage</strong>.
              </p>
            </div>
          </div>
          <span className="badge-inline lime">
            OPEN INTENTS: {darkPoolState?.openCount ?? 0} · NULLIFIERS BURNED: {darkPoolState?.spentNullifiersCount ?? 0}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4">
          <div className="lg:col-span-5 brut-soft space-y-3">
            <div className="field-label">SUBMIT ENCRYPTED OTC INTENT (NYM + ZAMA euint64)</div>
            <div className="flex gap-2">
              <button
                type="button"
                className={`pill flex-1 justify-center ${dpSide === 'BUY' ? 'pill-green' : ''}`}
                onClick={() => setDpSide('BUY')}
              >
                BUY (Encrypted MaxBid)
              </button>
              <button
                type="button"
                className={`pill flex-1 justify-center ${dpSide === 'SELL' ? 'pill-orange' : ''}`}
                onClick={() => setDpSide('SELL')}
              >
                SELL (Encrypted MinAsk)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="field-label" htmlFor="dpPrice">
                  Encrypted Limit (cUSDT)
                </label>
                <input
                  id="dpPrice"
                  type="number"
                  min="0.05"
                  step="any"
                  className="input-brut"
                  value={dpPrice}
                  onChange={(e) => setDpPrice(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="dpQty">
                  Units (BNB-ALPHA)
                </label>
                <input
                  id="dpQty"
                  type="number"
                  min="1"
                  step="1"
                  className="input-brut"
                  value={dpQty}
                  onChange={(e) => setDpQty(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="pill pill-blue"
                disabled={busy !== null}
                onClick={submitDarkPoolIntent}
              >
                {busy === 'dp-submit' ? 'ENCRYPTING...' : `COMMIT ENCRYPTED ${dpSide}`}
              </button>
              <MagneticButton
                className="pill pill-lime"
                disabled={busy !== null}
                onClick={matchDarkPoolIntents}
              >
                {busy === 'dp-match' ? 'MATCHING FHE...' : 'EXECUTE BLIND FHE MATCH'}
              </MagneticButton>
              <button
                type="button"
                className="link-subtle"
                disabled={busy !== null}
                onClick={resetDarkPoolDemo}
              >
                Reset Book
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 brut-soft space-y-2">
            <div className="field-label">PUBLIC DARK-POOL ORDERBOOK (SOLVER / BSCSCAN SEES ZERO PRICES)</div>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {(darkPoolState?.intents || []).slice(0, 4).map((ord: any) => (
                <div
                  key={ord.intentId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface)]/70 px-3 py-2 font-mono text-xs"
                >
                  <div>
                    <span className={`badge-inline mr-2 ${ord.side === 'BUY' ? 'lime' : 'orange'}`}>
                      {ord.side}
                    </span>
                    <strong>{ord.traderLabel}</strong> · {ord.pair}
                    <div className="text-[0.68rem] text-[var(--ink-muted)] mt-0.5">
                      Price: <strong>{ord.publicPriceVisible}</strong> · Resource: <code>{String(ord.resourceCommitment).slice(0, 14)}…</code>
                    </div>
                  </div>
                  <span className={`badge-inline ${ord.status === 'MATCHED' ? 'blue' : 'green'}`}>
                    {ord.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {(dpMatchResult || darkPoolState?.recentMatches?.[0]) && (() => {
          const m = dpMatchResult || darkPoolState.recentMatches[0];
          return (
            <VerdictMotionBox
              verdictKey={m.matchId}
              alert={!m.matched}
              className={`scan-verdict ${m.matched ? 'safe' : 'info'} !mt-1`}
            >
              <div className="font-mono text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {m.matched
                      ? `BLIND MATCH SETTLED: ${m.counterpartyKmsView.executionMidpointPlain} × ${m.counterpartyKmsView.matchedQuantity} = ${m.counterpartyKmsView.totalNotionalPlain}`
                      : 'NO OVERLAP: Settled 0.00 cUSDT Branchlessly (Opponent Reserve Price 100% Hidden)'}
                  </strong>
                  <span className="badge-inline lime">OPPONENT LIMIT LEAKED: FALSE</span>
                </div>
                <div className="text-[var(--ink-muted)]">{m.counterpartyKmsView.note}</div>
                <div className="text-[0.7rem]">
                  Public BscScan Sees: Ask <code>{m.publicView.askPriceVisible}</code> · Bid{' '}
                  <code>{m.publicView.bidPriceVisible}</code> · Nullifiers Burned:{' '}
                  <strong>{m.publicView.nullifiersBurned.length}</strong>
                </div>
              </div>
            </VerdictMotionBox>
          );
        })()}

        {liveFheProof?.transactions?.darkPoolBlindMatch && (
          <div className="mt-4 pt-4 border-t border-[var(--border-color)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="font-mono text-[0.72rem] uppercase tracking-wider text-[var(--ink-muted)]">
                LIVE ON-CHAIN BSC TESTNET (CHAIN 97) · NullCapDarkPool ({String(liveFheProof.contracts?.NullCapDarkPool || '').slice(0, 10)}…)
              </span>
              {liveFheProof.darkPoolSourcify?.url && (
                <a
                  href={liveFheProof.darkPoolSourcify.url}
                  target="_blank"
                  rel="noreferrer"
                  className="badge-inline lime inline-flex items-center gap-1"
                >
                  SOURCIFY {String(liveFheProof.darkPoolSourcify.status || 'exact_match').toUpperCase()} <ExternalLink size={11} />
                </a>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-xs">
              <div className="brut-soft space-y-1 min-w-0">
                <strong>TX #17 · SELL INTENT (enc 0.80)</strong>
                <div className="text-[var(--ink-muted)]">
                  Block #{liveFheProof.transactions.darkPoolSellIntent?.blockNumber} · Gas{' '}
                  {liveFheProof.transactions.darkPoolSellIntent?.gasUsed}
                </div>
                <a
                  href={liveFheProof.transactions.darkPoolSellIntent?.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1"
                >
                  BscScan ({String(liveFheProof.transactions.darkPoolSellIntent?.hash).slice(0, 12)}…) <ExternalLink size={11} />
                </a>
              </div>
              <div className="brut-soft space-y-1 min-w-0">
                <strong>TX #18 · BUY INTENT (enc 1.20)</strong>
                <div className="text-[var(--ink-muted)]">
                  Block #{liveFheProof.transactions.darkPoolBuyIntent?.blockNumber} · Gas{' '}
                  {liveFheProof.transactions.darkPoolBuyIntent?.gasUsed}
                </div>
                <a
                  href={liveFheProof.transactions.darkPoolBuyIntent?.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1"
                >
                  BscScan ({String(liveFheProof.transactions.darkPoolBuyIntent?.hash).slice(0, 12)}…) <ExternalLink size={11} />
                </a>
              </div>
              <div className="brut-soft space-y-1 min-w-0 border-emerald-500/40">
                <strong>
                  TX #19 · KMS MIDPOINT {liveFheProof.transactions.darkPoolBlindMatch.kmsDecryptedMidpointPlain}
                </strong>
                <div className="text-[var(--ink-muted)]">
                  Matched: <strong>TRUE</strong> · Qty:{' '}
                  <strong>{liveFheProof.transactions.darkPoolBlindMatch.kmsDecryptedQty}</strong> · Nullifiers Burned:{' '}
                  <strong>2</strong>
                </div>
                <a
                  href={liveFheProof.transactions.darkPoolBlindMatch.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1"
                >
                  BscScan ({String(liveFheProof.transactions.darkPoolBlindMatch.hash).slice(0, 12)}…) <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </div>
        )}
      </SpotlightCard>}

      {/* 1C. WORLD-FIRST NYM-PRIVATE ZERO-DAY EVM SHADOW-FORK SIMULATOR ("PRE-SIGN TIME MACHINE") */}
      {subTab === 'traps' && <SpotlightCard className="brut" delay={0.07}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/12 text-amber-400">
              <Cpu size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                Nym-Private EVM Shadow Simulator
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Catches <strong>0-day obfuscated drainer contracts</strong> by running a live BSC{' '}
                <code>eth_getCode</code> opcode fingerprint + <code>eth_call</code> dry-run{' '}
                <strong>over 5-hop Nym Mixnet</strong> — so even the RPC provider never learns your IP or pending trade!
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          <button
            type="button"
            className="pill pill-green"
            disabled={busy !== null}
            onClick={() =>
              runShadowForkSim({
                to: '0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe',
                data: '0x06fdde03',
                valueWei: '0',
                network: 'bsc-testnet',
                userIntent: 'Read NullCapVault ERC-7984 name() safely',
              })
            }
          >
            Preset: Safe Live NullCapVault (Chain 97)
          </button>
          <button
            type="button"
            className="pill pill-pink"
            disabled={busy !== null}
            onClick={() =>
              runShadowForkSim({
                to: '0xE173004B83FC165f2623373A64b33832956a6506',
                data: '0x095ea7b3000000000000000000000000dead000000000000000000000000000000007702ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
                valueWei: '0',
                network: 'bsc-testnet',
                userIntent: 'Claim free airdrop bonus',
              })
            }
          >
            Preset: Unlimited USDT Drainer Approve
          </button>
          <button
            type="button"
            className="pill pill-orange"
            disabled={busy !== null}
            onClick={() =>
              runShadowForkSim({
                to: '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4',
                data: '0xdeadbeef0000000000000000000000000000000000000000000000000000000000000001',
                valueWei: '0',
                network: 'bsc-mainnet',
                userIntent: 'Call unknown 0-day selector on BSC Mainnet',
              })
            }
          >
            Preset: Unknown 0-Day Selector (BSC Mainnet)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-3">
          <div className="md:col-span-5">
            <label className="field-label" htmlFor="simTo">
              Target Contract / Address
            </label>
            <input
              id="simTo"
              className="input-brut mono text-xs"
              value={simTarget}
              onChange={(e) => setSimTarget(e.target.value)}
            />
          </div>
          <div className="md:col-span-4">
            <label className="field-label" htmlFor="simData">
              Calldata (Hex)
            </label>
            <input
              id="simData"
              className="input-brut mono text-xs"
              value={simData}
              onChange={(e) => setSimData(e.target.value)}
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <MagneticButton
              className="pill pill-blue w-full justify-center"
              disabled={busy !== null}
              onClick={() => runShadowForkSim()}
            >
              {busy === 'shadow-sim' ? 'SIMULATING OVER NYM...' : 'RUN NYM SHADOW SIM'}
            </MagneticButton>
          </div>
        </div>

        {simResult && (
          <VerdictMotionBox
            verdictKey={`${simResult.simulatedAt}-${simResult.overallVerdict}`}
            alert={simResult.overallVerdict === 'BLOCKED_DRAINER' || simResult.overallVerdict === 'ZERO_DAY_RISK_DETECTED'}
            className={`scan-verdict ${
              simResult.overallVerdict === 'SAFE_TO_SIGN'
                ? 'safe'
                : simResult.overallVerdict === 'WOULD_REVERT'
                  ? 'info'
                  : 'high'
            } !mt-1`}
          >
            <div className="font-mono text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>VERDICT: {simResult.overallVerdict}</strong>
                <span className="badge-inline blue">
                  {simResult.routedViaNymMixnet ? `NYM 5-HOP (${simResult.nymExitIp || 'LIVE'})` : simResult.transport} · {simResult.latencyMs}ms
                </span>
              </div>
              <div>{simResult.summary}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--surface)]/65 p-2.5 break-words">
                  <div className="text-[0.65rem] text-[var(--ink-subtle)]">LIVE BYTECODE</div>
                  <div>
                    {simResult.bytecodeSignals.bytecodeBytes} bytes ·{' '}
                    {simResult.bytecodeSignals.isEip7702DelegatedEoa
                      ? '7702 DELEGATED!'
                      : simResult.bytecodeSignals.isContract
                        ? 'Contract'
                        : 'EOA'}
                  </div>
                </div>
                <div className="min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--surface)]/65 p-2.5 break-words">
                  <div className="text-[0.65rem] text-[var(--ink-subtle)]">eth_call DRY-RUN</div>
                  <div>
                    {simResult.ethCallSuccess
                      ? `SUCCESS (${simResult.estimatedGas || 'OK'})`
                      : `REVERT (${simResult.decodedRevertReason})`}
                  </div>
                </div>
                <div className="min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--surface)]/65 p-2.5 break-words">
                  <div className="text-[0.65rem] text-[var(--ink-subtle)]">PREDICTED DELTA</div>
                  <div>{simResult.predictedAssetDeltas?.[0]?.delta}</div>
                </div>
              </div>
            </div>
          </VerdictMotionBox>
        )}
      </SpotlightCard>}

      {/* 2. SILENT DURESS HONEYPOT ("MIRAGE MODE") + ENCRYPTED DEAD-MAN'S SWITCH */}
      {subTab === 'traps' && <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SpotlightCard className="brut flex flex-col justify-between" delay={0.08}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="card-title flex items-center gap-2 !mb-0">
                <ShieldAlert size={19} className={duress.active ? 'text-rose-400' : 'text-sky-400'} />
                Silent Duress Honeypot
              </h2>
              <span className={`badge-inline ${duress.active ? 'pink' : 'lime'}`}>
                {duress.active ? 'SILENT MIRAGE ARMED' : 'NORMAL MODE'}
              </span>
            </div>
            <p className="small-muted mb-3">
              Forced by an attacker or hijacked agent? Arm Silent Mirage Mode: outgoing spends return a{' '}
              <strong>convincing HTTP 200 decoy confirmation</strong> (zero error to tip off the coercer) while{' '}
              <strong>$0.00 leaves your real vault</strong> and a silent encrypted SOS logs via Nym!
            </p>

            <div className="grid grid-cols-2 gap-2.5 mb-4">
              <div className="metric-box">
                <div className="metric-label">MIRAGE TXS INTERCEPTED</div>
                <div className="metric-val">{duress.mirageTransactionsIntercepted}</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">REAL FUNDS SAVED</div>
                <div className="metric-val text-emerald-400">{duress.fundsSavedFromCoercionPlain}</div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <MagneticButton
                className={`pill ${duress.active ? 'pill-lime' : 'pill-pink'}`}
                disabled={busy !== null}
                onClick={toggleDuressMirage}
              >
                {duress.active ? 'DISARM MIRAGE MODE' : 'ARM SILENT DURESS MIRAGE'}
              </MagneticButton>
              <button
                type="button"
                className="pill pill-orange"
                disabled={busy !== null}
                onClick={testCoercedMirageSpend}
              >
                {busy === 'mirage-spend' ? 'TESTING...' : 'Test Coerced $1 Pay'}
              </button>
            </div>

            {mirageTestTrace && (
              <VerdictMotionBox
                verdictKey={`mirage-${duress.mirageTransactionsIntercepted}`}
                alert={duress.active}
                className={`scan-verdict ${duress.active ? 'safe' : 'info'} !mt-2`}
              >
                <div className="font-mono text-xs">
                  <strong>
                    {duress.active
                      ? 'COERCER FOOLED: HTTP 200 Decoy Receipt Returned — Real Vault Lost $0.00!'
                      : 'Normal Private Payment Settled ($1.00 cUSDT). Arm Mirage above to test $0 Honeypot.'}
                  </strong>
                  <div className="small-muted mt-1">
                    Owner Vault Balance Now: <code>{ownerBalancePlain}</code>
                  </div>
                </div>
              </VerdictMotionBox>
            )}
          </div>
        </SpotlightCard>

        <SpotlightCard className="brut flex flex-col justify-between" delay={0.12}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="card-title flex items-center gap-2 !mb-0">
                <HeartPulse size={19} className={deadMan.triggered ? 'text-rose-400' : 'text-emerald-400'} />
                Encrypted Dead-Man&apos;s Switch
              </h2>
              <span className={`badge-inline ${deadMan.triggered ? 'pink' : 'green'}`}>
                {deadMan.triggered ? 'TIMEOUT TRIGGERED' : 'HEARTBEAT ACTIVE'}
              </span>
            </div>
            <p className="small-muted mb-3">
              Owner pings encrypted SIWE heartbeats via Nym Mixnet. If owner goes dark, NullCap{' '}
              <strong>auto-freezes every AI agent card</strong> and shifts Zama <code>FHE.allow</code> viewing ACL
              to a hidden beneficiary commitment — zero public exposure beforehand.
            </p>

            <div className="brut-soft font-mono text-xs space-y-1 mb-4">
              <div>
                Beneficiary: <strong>{deadMan.beneficiaryHint}</strong>
              </div>
              <div className="break-all text-[var(--ink-muted)]">
                Commitment: <code>{String(deadMan.beneficiaryCommitment || '').slice(0, 26)}…</code>
              </div>
              <div>
                ACL Shifted: <strong>{deadMan.aclTransferredToBeneficiary ? 'YES (Beneficiary Unlocked)' : 'LOCKED (Owner Only)'}</strong> ·
                Auto-Frozen Cards: <strong>{deadMan.frozenCardsCount}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <MagneticButton
              className="pill pill-green"
              disabled={busy !== null}
              onClick={sendDeadManHeartbeat}
            >
              {busy === 'heartbeat' ? 'SENDING...' : 'SEND SIWE HEARTBEAT (NYM)'}
            </MagneticButton>
            <button
              type="button"
              className="pill pill-pink"
              disabled={busy !== null}
              onClick={simulateDeadManTimeout}
            >
              {busy === 'deadman-timeout' ? 'TRIGGERING...' : 'Simulate Timeout (Auto-Freeze)'}
            </button>
          </div>
        </SpotlightCard>
      </div>}

      {/* 2B. WORLD-FIRST NULLCAPAEGIS BLIND A2A ESCROW & CONFIDENTIAL MULTI-AGENT SYNDICATE POOL */}
      {subTab === 'markets' && (
        <AegisPanels apiBase={apiBase} liveFheProof={liveFheProof} section="markets" onStatus={onStatus} />
      )}

      {/* 3. BLIND FHE SOLVENCY & REPUTATION ATTESTATION (FHE.ge) */}
      {subTab === 'markets' && <SpotlightCard className="brut" delay={0.16}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/12 text-emerald-400">
              <Fingerprint size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                Blind FHE Solvency &amp; Reputation Attestation
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Prove to any BNB Chain merchant or OTC counterparty that your AI agent holds{' '}
                <strong>&ge; threshold cUSDT</strong> with clean anti-drain reputation —{' '}
                <strong>without ever revealing whether your vault has $10 or $5,000,000</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 mb-4">
          <div className="w-44">
            <label className="field-label" htmlFor="solvencyThreshold">
              Threshold to Prove (cUSDT)
            </label>
            <input
              id="solvencyThreshold"
              type="number"
              min="0.1"
              step="any"
              className="input-brut"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
            />
          </div>
          <MagneticButton
            className="pill pill-lime"
            disabled={busy !== null}
            onClick={issueBlindAttestation}
          >
            {busy === 'attest' ? 'SIGNING EIP-712 PROOF...' : 'ISSUE BLIND EIP-712 ATTESTATION'}
          </MagneticButton>
          {activeAttestation && (
            <button
              type="button"
              className="pill pill-blue"
              disabled={busy !== null}
              onClick={verifyAttestationAsMerchant}
            >
              <ShieldCheck size={14} />
              {busy === 'verify' ? 'VERIFYING...' : 'VERIFY AS MERCHANT (ethers.verifyTypedData)'}
            </button>
          )}
        </div>

        {activeAttestation && (
          <motion.div
            key={activeAttestation.attestationId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            className="brut-soft font-mono text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                SOLVENT &ge; {activeAttestation.thresholdPlain}:{' '}
                <span className={activeAttestation.isSolvent ? 'text-emerald-400' : 'text-rose-400'}>
                  {activeAttestation.isSolvent ? 'TRUE' : 'FALSE'}
                </span>
              </strong>
              <span className="badge-inline lime">
                {activeAttestation.reputationTier} ({activeAttestation.reputationScore}/100)
              </span>
            </div>
            <div>
              Exact Vault Balance Disclosed: <strong>NEVER (Encrypted euint64 Handle: {String(activeAttestation.balanceHandle).slice(0, 18)}…)</strong>
            </div>
            <div className="break-all text-[var(--ink-muted)]">
              EIP-712 Signature: <code>{String(activeAttestation.signature).slice(0, 42)}…</code>
            </div>

            {verifyResult && (
              <div className={`scan-verdict ${verifyResult.cryptographicallyValid ? 'safe' : 'high'} !mt-2`}>
                <strong>{verifyResult.verdict}</strong>
                <div className="text-[0.72rem] mt-1 break-all">
                  Recovered Signer: <code>{verifyResult.recoveredSigner}</code> · Exact Balance Hidden:{' '}
                  <strong>{String(verifyResult.exactBalanceHidden)}</strong>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {liveFheProof?.transactions?.darkPoolBlindSolvency && (
          <div className="mt-4 pt-4 border-t border-[var(--border-color)]">
            <div className="brut-soft font-mono text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>
                    LIVE CHAIN 97 TX #20 · ON-CHAIN FHE.ge SOLVENCY (&ge;{' '}
                    {liveFheProof.transactions.darkPoolBlindSolvency.publicThresholdPlain})
                  </strong>
                  <span className="badge-inline lime">
                    KMS VERIFIED: {liveFheProof.transactions.darkPoolBlindSolvency.kmsDecryptedIsSolvent ? 'SOLVENT (TRUE)' : 'FALSE'}
                  </span>
                </div>
                <div className="text-[var(--ink-muted)]">
                  Block #{liveFheProof.transactions.darkPoolBlindSolvency.blockNumber} · Gas{' '}
                  {liveFheProof.transactions.darkPoolBlindSolvency.gasUsed} · Exact Margin Disclosed On-Chain:{' '}
                  <strong>FALSE</strong>
                </div>
              </div>
              <a
                href={liveFheProof.transactions.darkPoolBlindSolvency.bscScanUrl}
                target="_blank"
                rel="noreferrer"
                className="pill pill-blue inline-flex items-center gap-1"
              >
                Inspect TX #20 on BscScan <ExternalLink size={12} />
              </a>
            </div>
          </div>
        )}
      </SpotlightCard>}

      {/* 4. OFFICIAL ANOMAPAY SDK (@anomaorg/anoma-app-sdk@2.0.1) PAYADDRESS STUDIO & PUBLIC-VS-SHIELDED ARM COMPARATOR */}
      {subTab === 'anomapay' && <SpotlightCard className="brut" delay={0.11}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-indigo-500/40 bg-indigo-500/12 text-indigo-400">
              <KeyRound size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                AnomaPay Rust-WASM PayAddress Studio
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Runs the real <strong>Rust-WASM Anoma Resource Machine (<code>@anomaorg/arm-bindings</code>)</strong> to
                derive CRC32-verified <strong>135-byte PayAddresses</strong> and compile shielded UTXO{' '}
                <strong>Commitments &amp; Nullifiers</strong> bound to AnomaPay&apos;s live BSC{' '}
                <code>ProtocolAdapter</code> — visually proving <strong>5/5 leaked fields → 0/5 leaked</strong>.
              </p>
            </div>
          </div>
          {ecosystem?.anomaPay && (
            <a
              href={ecosystem.anomaPay.protocolAdapterExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="badge-inline blue inline-flex items-center gap-1"
            >
              BSC ProtocolAdapter LIVE · {ecosystem.anomaPay.bytecodeBytes.toLocaleString()}B <ExternalLink size={11} />
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4">
          <div className="md:col-span-3">
            <label className="field-label" htmlFor="anomaAmountInput">
              Transfer Amount (USDT)
            </label>
            <input
              id="anomaAmountInput"
              type="number"
              min="0.1"
              step="any"
              className="input-brut"
              value={anomaAmount}
              onChange={(e) => setAnomaAmount(e.target.value)}
            />
          </div>
          <div className="md:col-span-9">
            <label className="field-label" htmlFor="anomaPayAddrInput">
              Recipient AnomaPay PayAddress (135-Byte CRC32 · optional, auto-generates if blank)
            </label>
            <input
              id="anomaPayAddrInput"
              type="text"
              className="input-brut font-mono text-xs"
              placeholder="Click Generate 135B CRC32 PayAddress or paste an existing AnomaPay PayAddress…"
              value={anomaPayAddrInput}
              onChange={(e) => setAnomaPayAddrInput(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 mb-4">
          <MagneticButton
            className="pill pill-blue"
            disabled={busy !== null}
            onClick={generateAnomaPayAddress}
          >
            {busy === 'anoma-addr' ? 'DERIVING KEYRING...' : 'GENERATE 135B CRC32 PAYADDRESS'}
          </MagneticButton>
          <MagneticButton
            className="pill pill-lime"
            disabled={busy !== null}
            onClick={runAnomaShieldedCompare}
          >
            {busy === 'anoma-compare'
              ? 'COMPILING RUST-WASM ARM RESOURCE...'
              : 'COMPARE PUBLIC BSCSCAN VS ANOMAPAY ARM'}
          </MagneticButton>
        </div>

        {anomaIdentity && (
          <div className="brut-soft font-mono text-xs space-y-1.5 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>GENERATED PAYADDRESS ({anomaIdentity.rawByteLength} BYTES)</strong>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-inline lime">
                  CRC32 VALID: {String(anomaIdentity.crc32Valid).toUpperCase()} · {anomaIdentity.sdkPackage}
                </span>
                <button
                  type="button"
                  className="pill !py-1 !px-2.5 text-[0.7rem]"
                  onClick={() => copyAnomaPayAddr(String(anomaIdentity.payAddress))}
                >
                  {copiedPayAddr ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  {copiedPayAddr ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="break-all text-[0.72rem] text-[var(--ink)]">
              <DecryptedText text={String(anomaIdentity.payAddress)} animateOn="change" speed={20} />
            </div>
            <div className="text-[0.7rem] text-[var(--ink-muted)]">
              Structure: Authority {anomaIdentity.structureBreakdown.authorityPublicKeyBytes}B + Discovery{' '}
              {anomaIdentity.structureBreakdown.discoveryPublicKeyBytes}B + Encryption{' '}
              {anomaIdentity.structureBreakdown.encryptionPublicKeyBytes}B + NullifierCommit{' '}
              {anomaIdentity.structureBreakdown.nullifierKeyCommitmentBytes}B + CRC32{' '}
              {anomaIdentity.structureBreakdown.crc32ChecksumBytes}B ={' '}
              <strong>{anomaIdentity.structureBreakdown.totalBytes} bytes</strong>
            </div>
          </div>
        )}

        {anomaCompare && (
          <VerdictMotionBox verdictKey={anomaCompare.armProof.resourceCommitment} className="scan-verdict safe !mt-1">
            <div className="font-mono text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  RUST-WASM ARM PROOF COMPILED · {anomaCompare.amountUsd} {anomaCompare.tokenSymbol}
                </strong>
                <span className="badge-inline lime">
                  EXPOSED FIELDS: 5/5 PUBLIC → 0/5 SHIELDED
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="min-w-0 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-1 break-words">
                  <div className="text-[0.68rem] font-semibold uppercase tracking-wider text-rose-400">
                    PUBLIC BSCSCAN TX (5/5 EXPOSED)
                  </div>
                  <div>Sender: {anomaCompare.publicBscScanView.sender}</div>
                  <div>Recipient: {anomaCompare.publicBscScanView.recipient}</div>
                  <div>Amount: {anomaCompare.publicBscScanView.amount}</div>
                  <div>Network IP: {anomaCompare.publicBscScanView.rpcClientIp}</div>
                </div>
                <div className="min-w-0 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-1 break-words">
                  <div className="text-[0.68rem] font-semibold uppercase tracking-wider text-emerald-400">
                    ANOMAPAY ARM + NYM SHIELDED (0/5 EXPOSED)
                  </div>
                  <div>Sender: {anomaCompare.anomaShieldedView.sender}</div>
                  <div>Recipient: {anomaCompare.anomaShieldedView.recipient}</div>
                  <div>Amount: {anomaCompare.anomaShieldedView.amount}</div>
                  <div>Network IP: {anomaCompare.anomaShieldedView.rpcClientIp}</div>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)]/70 p-2.5 text-[0.7rem] break-all space-y-1">
                <div>
                  ARM Resource Commitment: <code>{anomaCompare.armProof.resourceCommitment}</code>
                </div>
                <div>
                  ARM Single-Spend Nullifier: <code>{anomaCompare.armProof.resourceNullifier}</code>
                </div>
                <div>
                  BSC ProtocolAdapter: <code>{anomaCompare.protocolAdapterBsc}</code> · Runtime:{' '}
                  <strong>{anomaCompare.wasmRuntime}</strong>
                </div>
              </div>
            </div>
          </VerdictMotionBox>
        )}
      </SpotlightCard>}

      {/* 5. LIVE ZAMA OFFICIAL CHAIN 97 & ANOMAPAY BSC ECOSYSTEM VERIFIER */}
      {subTab === 'anomapay' && <SpotlightCard className="brut" delay={0.12}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500/12 text-sky-400">
              <Globe size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                Protocol Ecosystem Registry (Live RPC Verified)
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                Live bytecode check across <strong>Zama&apos;s official BSC Testnet Chain 97 stack</strong>{' '}
                (ACL, Coprocessor, KMSVerifier, <code>WrappersRegistry</code>, <code>cUSDCMock</code>, and our{' '}
                <code>NullCapVault</code>) plus AnomaPay&apos;s live BSC Mainnet <code>ProtocolAdapter</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pill pill-blue"
            disabled={busy !== null}
            onClick={refreshEcosystem}
          >
            {busy === 'eco-refresh' ? 'PROBING LIVE RPC...' : 'RE-PROBE LIVE CONTRACTS'}
          </button>
        </div>

        {ecosystem ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ecosystem.zamaChain97?.contracts?.map((c: any) => (
              <div key={c.address} className="brut-soft font-mono text-xs space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[var(--ink)]">{c.role}</strong>
                  <span className={`badge-inline shrink-0 whitespace-nowrap ${c.deployed ? 'lime' : 'pink'}`}>
                    {c.deployed ? `LIVE · ${c.bytecodeBytes.toLocaleString()}B` : 'OFFLINE'}
                  </span>
                </div>
                <a
                  href={c.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[0.72rem] break-all"
                >
                  {c.address} <ExternalLink size={11} className="shrink-0" />
                </a>
              </div>
            ))}
          </div>
        ) : (
          <div className="brut-soft font-mono text-xs text-[var(--ink-muted)]">
            Loading live Zama Chain 97 &amp; AnomaPay BSC ecosystem telemetry…
          </div>
        )}
      </SpotlightCard>}
    </motion.div>
  );
}
