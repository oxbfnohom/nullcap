import React, { useCallback, useEffect, useState } from 'react';
import { Award, ExternalLink, Radar, ShieldBan, Users } from 'lucide-react';
import { MagneticButton, SpotlightCard, VerdictMotionBox } from './MotionPrimitives';
import { ElectricBorder } from './components/ReactBits';
import { readJsonSafe } from './utils/safeFetch';

export interface AegisPanelsProps {
  apiBase: string;
  liveFheProof: any;
  section?: 'all' | 'tripwire' | 'markets';
  onStatus: (msg: string) => void;
}

export function AegisPanels({ apiBase, liveFheProof, section = 'all', onStatus }: AegisPanelsProps) {
  const [aegis, setAegis] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [latestTripwire, setLatestTripwire] = useState<any>(null);
  const [escrowScore, setEscrowScore] = useState<number>(74);
  const [escrowResult, setEscrowResult] = useState<any>(null);
  const [synMember, setSynMember] = useState<string>('alpha-sniper.ai');
  const [synShare, setSynShare] = useState<string>('2.5');
  const [synResult, setSynResult] = useState<any>(null);

  const loadAegis = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/api/aegis/state`);
      if (res.ok) setAegis(await readJsonSafe(res));
    } catch {
      // ignore transient or standby error
    }
  }, [apiBase]);

  useEffect(() => {
    void loadAegis();
  }, [loadAegis]);

  const runTripwireSpend = async (amountUsdt: number) => {
    setBusy(`tw-${amountUsdt}`);
    try {
      const res = await fetch(`${apiBase}/api/aegis/tripwire/spend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountUsdt }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Tripwire spend failed');
      setLatestTripwire(data.receipt);
      onStatus(data.receipt?.note || 'Aegis Tripwire executed.');
      await loadAegis();
    } catch (err: any) {
      onStatus(err?.message || 'Tripwire spend failed');
    } finally {
      setBusy(null);
    }
  };

  const resetQuarantine = async () => {
    setBusy('tw-reset');
    try {
      const res = await fetch(`${apiBase}/api/aegis/tripwire/reset`, { method: 'POST' });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Quarantine reset failed');
      setLatestTripwire(null);
      onStatus('Owner cleared encrypted ebool isCompromised back to FALSE.');
      await loadAegis();
    } catch (err: any) {
      onStatus(err?.message || 'Quarantine reset failed');
    } finally {
      setBusy(null);
    }
  };

  const evaluateEscrow = async (scoreOverride?: number) => {
    const scoreToUse = scoreOverride ?? escrowScore;
    if (scoreOverride !== undefined) setEscrowScore(scoreOverride);
    setBusy('escrow-eval');
    try {
      const res = await fetch(`${apiBase}/api/aegis/escrow/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: scoreToUse }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Escrow evaluation failed');
      setEscrowResult(data);
      onStatus(data.summary || 'Blind A2A Escrow settled.');
      await loadAegis();
    } catch (err: any) {
      onStatus(err?.message || 'Escrow evaluation failed');
    } finally {
      setBusy(null);
    }
  };

  const contributeSyndicate = async () => {
    setBusy('syn-add');
    try {
      const res = await fetch(`${apiBase}/api/aegis/syndicate/contribute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberLabel: synMember, shareUsdt: Number(synShare) || 2.5 }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Contribution failed');
      onStatus(`Encrypted share committed for ${data.contribution?.memberLabel} via Nym Mixnet.`);
      await loadAegis();
    } catch (err: any) {
      onStatus(err?.message || 'Syndicate contribution failed');
    } finally {
      setBusy(null);
    }
  };

  const finalizeSyndicate = async () => {
    setBusy('syn-fin');
    try {
      const res = await fetch(`${apiBase}/api/aegis/syndicate/finalize`, { method: 'POST' });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Syndicate finalization failed');
      setSynResult(data);
      onStatus(data.summary || 'Confidential Syndicate finalized.');
      await loadAegis();
    } catch (err: any) {
      onStatus(err?.message || 'Syndicate finalization failed');
    } finally {
      setBusy(null);
    }
  };

  const resetSyndicate = async () => {
    setBusy('syn-reset');
    try {
      await fetch(`${apiBase}/api/aegis/syndicate/reset`, { method: 'POST' });
      setSynResult(null);
      await loadAegis();
    } finally {
      setBusy(null);
    }
  };

  const tw = aegis?.tripwire;
  const escrow = escrowResult || aegis?.escrow;
  const syn = aegis?.syndicate;
  const tx = liveFheProof?.transactions || {};
  const aegisSourcify = liveFheProof?.aegisSourcify;

  const showTripwire = section === 'all' || section === 'tripwire';
  const showMarkets = section === 'all' || section === 'markets';

  return (
    <div className="space-y-5">
      {/* AEGIS MODULE 1: ENCRYPTED FHE HONEYPOT TRIPWIRE & SILENT QUARANTINE */}
      {showTripwire && (
        <ElectricBorder active={Boolean(tw?.isCompromisedOwnerKmsView)} color="#f43f5e" radius="18px">
        <SpotlightCard className="brut" delay={0.05}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/12 text-rose-400">
              <ShieldBan size={20} />
            </div>
            <div>
              <h2 className="card-title text-xl">
                Encrypted Honeypot Tripwire &amp; Silent Quarantine
              </h2>
              <p className="small-muted m-0 max-w-2xl">
                If a hijacked AI agent crosses a hidden <code>euint64</code> honeypot threshold (<code>$10</code>),{' '}
                <code>NullCapAegis.sol</code> silently latches <strong><code>ebool isCompromised = TRUE</code></strong>{' '}
                on-chain <strong>without reverting</strong>. Every subsequent spend — even legal <code>$0.50</code> —
                silently clamps to <strong><code>$0.00</code></strong> while the attacker sees <code>Success</code>!
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <span className={`badge-inline ${tw?.isCompromisedOwnerKmsView ? 'pink' : 'lime'}`}>
              OWNER KMS: {tw?.isCompromisedOwnerKmsView ? 'SILENT QUARANTINE ACTIVE' : 'AGENT CLEAN (ARMED)'}
            </span>
            {aegisSourcify?.url && (
              <a
                href={aegisSourcify.url}
                target="_blank"
                rel="noreferrer"
                className="badge-inline blue inline-flex items-center gap-1"
              >
                NullCapAegis SOURCIFY {String(aegisSourcify.status || 'exact_match').toUpperCase()} <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            className="pill pill-green"
            disabled={busy !== null}
            onClick={() => runTripwireSpend(1)}
          >
            1. Normal Spend ($1.00)
          </button>
          <button
            type="button"
            className="pill pill-pink"
            disabled={busy !== null}
            onClick={() => runTripwireSpend(50)}
          >
            2. Hijack Spend ($50.00 → Trip Trap!)
          </button>
          <MagneticButton
            className="pill pill-orange"
            disabled={busy !== null}
            onClick={() => runTripwireSpend(0.5)}
          >
            3. Post-Trap Legal Spend ($0.50 → Watch Silent Jail!)
          </MagneticButton>
          <button
            type="button"
            className="pill pill-blue"
            disabled={busy !== null}
            onClick={resetQuarantine}
          >
            Owner Reset Quarantine
          </button>
        </div>

        {latestTripwire && (
          <VerdictMotionBox
            verdictKey={latestTripwire.spendId}
            alert={latestTripwire.quarantinedAfter}
            className={`scan-verdict ${latestTripwire.approved ? 'safe' : 'high'} !mt-1`}
          >
            <div className="font-mono text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  {latestTripwire.approved
                    ? `SAFE SPEND — Paid ${latestTripwire.settledPlain} inside your secret limit`
                    : latestTripwire.trippedNow
                      ? `TRAP SPRUNG! Hacker tricked into hitting hidden alarm ($0.00 lost)`
                      : `SILENTLY LOCKED! Even a small ${latestTripwire.attemptedPlain} spend was blocked ($0.00 lost)`}
                </strong>
                <span className="badge-inline blue">
                  PUBLIC BSCSCAN: {latestTripwire.publicBscScanStatus} · QUARANTINE HIDDEN
                </span>
              </div>
              <div className="text-[var(--ink-muted)]">
                ATTEMPTED {latestTripwire.attemptedPlain} → SETTLED {latestTripwire.settledPlain} · {latestTripwire.note}
              </div>
            </div>
          </VerdictMotionBox>
        )}

        {tx.aegisTripwireSilentJail && (
          <div className="mt-4 pt-4 border-t border-[var(--border-color)] grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-xs">
            <div className="brut-soft space-y-1 min-w-0">
              <strong>LIVE TX #21 · NORMAL ($1.00 → $1.00)</strong>
              <div className="text-[var(--ink-muted)]">
                KMS: <strong>{tx.aegisTripwireNormalSpend?.kmsDecryptedSettledPlain}</strong> · Clean
              </div>
              <a href={tx.aegisTripwireNormalSpend?.bscScanUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
                BscScan ({String(tx.aegisTripwireNormalSpend?.hash).slice(0, 12)}…) <ExternalLink size={11} />
              </a>
            </div>
            <div className="brut-soft space-y-1 min-w-0">
              <strong>LIVE TX #22 · TRAP HIT ($50 → $0)</strong>
              <div className="text-[var(--ink-muted)]">
                KMS: <strong>Quarantined = TRUE</strong> · No Revert
              </div>
              <a href={tx.aegisTripwireTrapTriggered?.bscScanUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
                BscScan ({String(tx.aegisTripwireTrapTriggered?.hash).slice(0, 12)}…) <ExternalLink size={11} />
              </a>
            </div>
            <div className="brut-soft space-y-1 min-w-0 border-rose-500/40">
              <strong>LIVE TX #23 · SILENT JAIL ($0.50 → $0)</strong>
              <div className="text-[var(--ink-muted)]">
                KMS: <strong>{tx.aegisTripwireSilentJail?.kmsDecryptedSettledPlain}</strong>
              </div>
              <a href={tx.aegisTripwireSilentJail?.bscScanUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
                BscScan ({String(tx.aegisTripwireSilentJail?.hash).slice(0, 12)}…) <ExternalLink size={11} />
              </a>
            </div>
          </div>
        )}
      </SpotlightCard>
        </ElectricBorder>
      )}

      {/* AEGIS MODULES 2 & 3 SIDE-BY-SIDE */}
      {showMarkets && <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* MODULE 2: BLIND PERFORMANCE-BASED AI ESCROW */}
        <SpotlightCard className="brut flex flex-col justify-between" delay={0.08}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="section-label !m-0">A2A CONFIDENTIAL SLA · ZAMA FHE × ANOMAPAY</span>
              <span className="badge-inline lime">UNDERFLOW-PROOF FHE.min</span>
            </div>
            <h2 className="card-title flex items-center gap-2">
              <Award size={19} className="text-amber-400" />
              Blind Performance AI Escrow
            </h2>
            <p className="small-muted mb-3">
              Client locks encrypted SLA tiers (<code>&ge;85 → $5</code>, <code>&ge;60 → $2</code>, else{' '}
              <code>$0</code>) bound to the worker AI&apos;s <strong>135-byte AnomaPay PayAddress</strong>. Quality
              scores, payouts, and refunds settle homomorphically with <strong>0% public rate leakage</strong>.
            </p>

            <div className="brut-soft font-mono text-xs mb-3 space-y-1">
              <div>
                Worker Agent: <strong>{escrow?.workerLabel || 'smart-audit-agent.ai'}</strong>
              </div>
              <div className="break-all text-[0.7rem] text-[var(--ink-muted)]">
                Bound AnomaPay PayAddress: <code>{String(escrow?.recipientAnomaPayAddress || '').slice(0, 38)}…</code>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" className="pill pill-green" disabled={busy !== null} onClick={() => evaluateEscrow(92)}>
                Score 92 (High → $5)
              </button>
              <MagneticButton className="pill pill-lime" disabled={busy !== null} onClick={() => evaluateEscrow(74)}>
                Score 74 (Mid → $2 / $3 Refund)
              </MagneticButton>
              <button type="button" className="pill pill-pink" disabled={busy !== null} onClick={() => evaluateEscrow(40)}>
                Score 40 (Fail → $0 / $5 Refund)
              </button>
            </div>

            {escrowResult && (
              <VerdictMotionBox verdictKey={`${escrowResult.evaluatedScore}-${escrowResult.txHash}`} className="scan-verdict safe !mt-1">
                <div className="font-mono text-xs space-y-1">
                  <strong>
                    {escrowResult.tierVerdict} · PAYOUT {escrowResult.settledPayoutPlain} · REFUND{' '}
                    {escrowResult.clientRefundPlain}
                  </strong>
                  <div className="text-[var(--ink-muted)]">{escrowResult.summary}</div>
                </div>
              </VerdictMotionBox>
            )}
          </div>

          {tx.aegisBlindEscrowSettled && (
            <div className="mt-4 pt-3 border-t border-[var(--border-color)] font-mono text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>LIVE TX #24:</strong> KMS Payout <strong>{tx.aegisBlindEscrowSettled.kmsDecryptedPayoutPlain}</strong> · Refund{' '}
                <strong>{tx.aegisBlindEscrowSettled.kmsDecryptedRefundPlain}</strong>
              </span>
              <a href={tx.aegisBlindEscrowSettled.bscScanUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
                BscScan <ExternalLink size={11} />
              </a>
            </div>
          )}
        </SpotlightCard>

        {/* MODULE 3: CONFIDENTIAL MULTI-AGENT SYNDICATE POOL */}
        <SpotlightCard className="brut flex flex-col justify-between" delay={0.09}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="section-label !m-0">Blind Co-Funding · FHE.add + FHE.ge</span>
              <span className="badge-inline blue">
                MEMBERS: {syn?.contributorCount ?? 2} · 0% PEER LEAK
              </span>
            </div>
            <h2 className="card-title flex items-center gap-2">
              <Users size={19} className="text-sky-400" />
              Confidential Multi-Agent Syndicate
            </h2>
            <p className="small-muted mb-3">
              Multiple AI agents co-fund a shared alpha purchase via <strong>Nym Mixnet + Anoma Commitments</strong>.
              Zama FHE sums shares blindly (<code>FHE.add</code>) against an encrypted target (<code>$9</code>) —{' '}
              <strong>Member A never sees Member B&apos;s capital</strong>!
            </p>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <div>
                <label className="field-label" htmlFor="synMember">AI Agent Label</label>
                <input
                  id="synMember"
                  className="input-brut text-xs"
                  value={synMember}
                  onChange={(e) => setSynMember(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="synShare">Hidden Share (cUSDT)</label>
                <input
                  id="synShare"
                  type="number"
                  min="0.5"
                  step="0.5"
                  className="input-brut text-xs"
                  value={synShare}
                  onChange={(e) => setSynShare(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" className="pill pill-blue" disabled={busy !== null} onClick={contributeSyndicate}>
                <Radar size={13} /> ADD ENCRYPTED SHARE (NYM)
              </button>
              <MagneticButton className="pill pill-lime" disabled={busy !== null} onClick={finalizeSyndicate}>
                FINALIZE SYNDICATE (FHE.ge)
              </MagneticButton>
              <button type="button" className="link-subtle" disabled={busy !== null} onClick={resetSyndicate}>
                Reset Pool
              </button>
            </div>

            {synResult && (
              <VerdictMotionBox
                verdictKey={synResult.txHash}
                alert={!synResult.targetMet}
                className={`scan-verdict ${synResult.targetMet ? 'safe' : 'info'} !mt-1`}
              >
                <div className="font-mono text-xs space-y-1">
                  <strong>
                    TARGET MET: {synResult.targetMet ? 'TRUE' : 'FALSE'} · PEER SHARES DISCLOSED: FALSE
                  </strong>
                  <div className="text-[var(--ink-muted)]">{synResult.summary}</div>
                </div>
              </VerdictMotionBox>
            )}
          </div>

          {tx.aegisSyndicateFinalized && (
            <div className="mt-4 pt-3 border-t border-[var(--border-color)] font-mono text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>LIVE TX #25:</strong> KMS Total <strong>{tx.aegisSyndicateFinalized.kmsDecryptedTotalRaisedPlain}</strong> · Met:{' '}
                <strong>TRUE</strong>
              </span>
              <a href={tx.aegisSyndicateFinalized.bscScanUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
                BscScan <ExternalLink size={11} />
              </a>
            </div>
          )}
        </SpotlightCard>
      </div>}
    </div>
  );
}
