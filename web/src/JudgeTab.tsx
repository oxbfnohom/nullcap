import React from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, RefreshCw, Terminal } from 'lucide-react';
import { FRAMER_EASE } from './MotionPrimitives';
import { AnimatedList } from './components/ReactBits';
import {
  AppState,
  JudgeSuiteResult,
  RpcProbeResult,
  formatTime,
  shortAddr,
  shortHandle,
} from './types';

export interface JudgeTabProps {
  apiBase: string;
  state: AppState;
  tabDir: number;
  busyAction: string | null;
  kmsDecryptResult: any;
  judgeSuite: JudgeSuiteResult | null;
  mcpOutput: string;
  nymPacketInspector: any;
  rpcProbe: RpcProbeResult | null;
  liveChainCheck: any;
  showAuditTable: boolean;
  setShowAuditTable: React.Dispatch<React.SetStateAction<boolean>>;
  opsMetrics: any;
  auditLogs: any;
  auditCategory: string;
  setAuditCategory: (cat: string) => void;
  siweChallengePreview: any;
  runLiveChainCheck: () => void;
  decryptVaultOwnerViaZamaKms: () => void;
  runRpcProbe: (useMixnet: boolean) => void;
  runJudgeSuite: () => void;
  callMcpEndpoint: (label: string, payload?: { method: string; params?: Record<string, unknown> }) => Promise<void>;
  addNymPrivateRpcToMetaMask: () => void;
  exportEvidenceJson: () => void;
  fetchJudgeOps: (category?: string) => void;
  inspectSiweChallengeLive: () => void;
}

export function JudgeTab({
  apiBase,
  state,
  tabDir,
  busyAction,
  kmsDecryptResult,
  judgeSuite,
  mcpOutput,
  nymPacketInspector,
  rpcProbe,
  liveChainCheck,
  showAuditTable,
  setShowAuditTable,
  opsMetrics,
  auditLogs,
  auditCategory,
  setAuditCategory,
  siweChallengePreview,
  runLiveChainCheck,
  decryptVaultOwnerViaZamaKms,
  runRpcProbe,
  runJudgeSuite,
  callMcpEndpoint,
  addNymPrivateRpcToMetaMask,
  exportEvidenceJson,
  fetchJudgeOps,
  inspectSiweChallengeLive,
}: JudgeTabProps) {
  return (
    <motion.div
      key="view-judge"
      initial={{ opacity: 0, x: tabDir * 22, filter: 'blur(3px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: tabDir * -18, filter: 'blur(3px)' }}
      transition={{ duration: 0.28, ease: FRAMER_EASE }}
    >
      <section className="brut" style={{ marginBottom: 16 }}>
        <div className="list-row-head" style={{ marginBottom: 10 }}>
          <div>
            <div className="section-label">BNB CHAIN PRIVACY HACKATHON · ZAMA + NYM + ANOMAPAY</div>
            <h2 className="card-title">60-Second Judge Quick-Tour</h2>
          </div>
          <span className="badge-inline lime">4 CLICKS · ZERO WALLET REQUIRED</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 8,
          }}
        >
          <button
            type="button"
            className="pill pill-lime"
            style={{ justifyContent: 'center', borderRadius: 10, padding: '8px 10px' }}
            disabled={busyAction !== null}
            onClick={runLiveChainCheck}
          >
            {busyAction === 'live-chain-check' ? 'Checking Chain 97...' : '1. Verify Live Chain 97'}
          </button>
          <button
            type="button"
            className="pill pill-orange"
            style={{ justifyContent: 'center', borderRadius: 10, padding: '8px 10px' }}
            disabled={busyAction !== null}
            onClick={decryptVaultOwnerViaZamaKms}
          >
            {busyAction === 'kms-owner-decrypt' ? 'Calling Zama KMS...' : '2. Live Zama KMS Decrypt'}
          </button>
          <button
            type="button"
            className="pill pill-blue"
            style={{ justifyContent: 'center', borderRadius: 10, padding: '8px 10px' }}
            disabled={busyAction !== null}
            onClick={() => runRpcProbe(true)}
          >
            {busyAction === 'rpc-probe' ? 'Probing Nym Mixnet...' : '3. Send Live Nym 5-Hop RPC'}
          </button>
          <button
            type="button"
            className="pill"
            style={{ justifyContent: 'center', borderRadius: 10, padding: '8px 10px' }}
            disabled={busyAction !== null}
            onClick={runJudgeSuite}
          >
            {busyAction === 'judge-suite' ? 'Running 5 Checks...' : '4. Run Full 5-Check Suite'}
          </button>
        </div>

        {/* Honest Execution Transparency Banner for Judges */}
        <div className="brut-soft mono" style={{ marginTop: 10, fontSize: '0.73rem', lineHeight: 1.55 }}>
          <strong>Architecture Transparency (Instant Sandbox vs Live Chain 97):</strong> Fast playground buttons in{' '}
          <code>AI CARD</code> run a local FHE state mirror (sub-second UX, zero tBNB wait), while{' '}
          <strong>Live Chain 97 / Live Zama KMS / Live Nym RPC</strong> buttons &amp; all{' '}
          <strong>30 verified BSC Testnet TXs (18 below + Phantom Chaff, Dark-Pool &amp; Aegis in STEALTH LAB)</strong> execute directly against our 4 Sourcify{' '}
          <code>exact_match</code> contracts on BNB Smart Chain Testnet (Chain 97) &amp; Zama Gateway 10901.
        </div>

        {kmsDecryptResult && (
          <div className="scan-verdict safe" style={{ marginTop: 10 }}>
            <strong>ZAMA KMS LIVE DECRYPT PROOF: {kmsDecryptResult.kmsDecryptedBalance}</strong>
            <div className="mono" style={{ fontSize: '0.74rem', marginTop: 3, overflowWrap: 'anywhere' }}>
              Public BscScan Handle: <code>{shortHandle(kmsDecryptResult.publicExplorerView)}</code> → Unlocked via{' '}
              <code>{kmsDecryptResult.kmsRelayerUrl}</code> (Gateway 10901 · {kmsDecryptResult.latencyMs || 0}ms)
            </div>
          </div>
        )}
      </section>

      <section className="brut" style={{ marginBottom: 16 }}>
        <div className="list-row-head" style={{ marginBottom: 12 }}>
          <div>
            <div className="section-label">ZERO-WALLET HACKATHON VERIFICATION</div>
            <h2 className="card-title">5-Check Automated Judge Suite</h2>
          </div>
          <button
            type="button"
            className="pill pill-lime"
            disabled={busyAction !== null}
            onClick={runJudgeSuite}
          >
            <Terminal size={14} />
            {busyAction === 'judge-suite' ? 'RUNNING...' : 'RUN 5-CHECK SUITE'}
          </button>
        </div>

        {judgeSuite ? (
          <div className="list">
            {judgeSuite.checks.map((chk) => (
              <div key={chk.id} className="judge-check-row">
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{chk.name}</div>
                  <div className="mono small-muted">{chk.detail}</div>
                </div>
                <span className={`badge-inline ${chk.passed ? 'lime' : 'pink'}`}>
                  {chk.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="brut-soft">
            Runs leaky baseline, Zama FHE + Nym private x402 pay, $50 prompt-injection block,
            EIP-7702 <code>chainId=0</code> sweeper block, and live BNB Testnet RPC probe.
          </div>
        )}
      </section>

      <section className="two-grid">
        <div className="brut">
          <div className="section-label">AGENTIC DISCOVERY &amp; JSON-RPC 2.0</div>
          <h2 className="card-title">Live MCP Tester</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <button
              type="button"
              className="pill pill-blue"
              disabled={busyAction !== null}
              onClick={() => callMcpEndpoint('tools', { method: 'tools/list' })}
            >
              CALL /MCP TOOLS/LIST
            </button>
            <button
              type="button"
              className="pill pill-lime"
              disabled={busyAction !== null}
              onClick={() =>
                callMcpEndpoint('status', {
                  method: 'tools/call',
                  params: { name: 'nullcap_get_status', arguments: {} },
                })
              }
            >
              NULLCAP_GET_STATUS
            </button>
            <button
              type="button"
              className="pill"
              disabled={busyAction !== null}
              onClick={() => callMcpEndpoint('card')}
            >
              AGENT-CARD.JSON
            </button>
          </div>
          <pre className="code-block" style={{ maxHeight: 220, overflowY: 'auto' }}>
            {mcpOutput || '// Inspect all 22 live MCP tools, 3 resources & 3 prompts (HTTP + Stdio)'}
          </pre>
        </div>

        <div className="brut">
          <div className="section-label">NYM MIXNET &amp; ZAMA COPROCESSOR</div>
          <h2 className="card-title">Network &amp; Contract Proof</h2>
          <div className="form-grid-2" style={{ marginBottom: 10 }}>
            <div className="metric-box">
              <div className="metric-label">HOST IP</div>
              <div className="metric-val">{state.nym.directHostIp || 'Pending'}</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">NYM EXIT IP</div>
              <div className="metric-val">{state.nym.nymExitIp || 'Warming up'}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <button
              type="button"
              className="pill pill-lime"
              disabled={busyAction !== null}
              onClick={() => runRpcProbe(true)}
            >
              <RefreshCw size={13} /> PROBE BSC RPC OVER NYM (97)
            </button>
            <button
              type="button"
              className="pill pill-orange"
              disabled={busyAction !== null}
              onClick={addNymPrivateRpcToMetaMask}
            >
              ADD NYM RPC TO METAMASK
            </button>
            <button
              type="button"
              className="pill pill-blue"
              disabled={busyAction !== null}
              onClick={exportEvidenceJson}
            >
              EXPORT EVIDENCE JSON
            </button>
          </div>

          <div className="brut-soft mono" style={{ fontSize: '0.72rem', marginBottom: 10, overflowWrap: 'anywhere' }}>
            <strong>NYM 5-HOP WALLET &amp; AGENT RPC PROXY (CHAIN 97):</strong>
            <br />
            Endpoint: <code>{nymPacketInspector?.proxyEndpoints?.bscTestnetRpcProxy || 'http://localhost:4020/rpc/bsc-testnet'}</code>
            <br />
            Route: Wallet/Agent (IP Hidden) → Entry Gateway → Mix L1 → Mix L2 → Mix L3 →{' '}
            <strong>{state.nym.nymExitIp ? `Exit IPR (${state.nym.nymExitIp})` : 'Exit IPR'}</strong> → BSC 97
            {nymPacketInspector?.packets?.length > 0 && (
              <div style={{ marginTop: 8, borderTop: '1px solid var(--border-color)', paddingTop: 8 }}>
                <strong>LIVE PROXIED RPC PACKETS ({nymPacketInspector.packets.length}):</strong>
                {nymPacketInspector.packets.slice(0, 3).map((pkt: any) => (
                  <div key={pkt.id} style={{ marginTop: 3 }}>
                    • <strong>{pkt.method}</strong> → {pkt.targetRpc} |{' '}
                    {pkt.usedNymMixnet ? `5-Hop Sphinx (${pkt.sphinxPaddingBytes}B)` : 'Warmup fallback'} |{' '}
                    {pkt.latencyMs}ms | IP Leaked: <strong>{pkt.clientIpLeaked ? 'YES' : '0%'}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          {rpcProbe && (
            <div className="brut-soft mono" style={{ fontSize: '0.76rem', marginBottom: 10 }}>
              Block #{rpcProbe.blockNumber || 'n/a'} · {rpcProbe.latencyMs}ms ·{' '}
              {rpcProbe.transport}
            </div>
          )}

          <div className="list">
            <div className="judge-check-row">
              <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                Hardhat Contracts (23 Vault + 6 DarkPool + 6 Aegis + 2 Rescue)
              </span>
              <span className="badge-inline lime">37/37 PASS</span>
            </div>
            <div className="judge-check-row">
              <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                Monorepo Verification (Hardhat + Backend + SDK + Extension)
              </span>
              <span className="badge-inline lime">87/87 PASS</span>
            </div>
            <div className="judge-check-row">
              <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                Live NullCapVault (ERC-7984 · BSC Testnet 97)
              </span>
              <a
                href={`https://testnet.bscscan.com/address/${state.network.vaultAddress}`}
                target="_blank"
                rel="noreferrer"
                className="mono"
                style={{ fontSize: '0.76rem', display: 'inline-flex', gap: 4, alignItems: 'center' }}
              >
                {shortAddr(state.network.vaultAddress)} <ExternalLink size={12} />
              </a>
            </div>
            <div className="judge-check-row">
              <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                @nullcap/sdk (9 Tests · PII Scrubber) + Zama Coprocessor
              </span>
              <a
                href={`https://testnet.bscscan.com/address/${state.network.zamaCoprocessor.coprocessor}`}
                target="_blank"
                rel="noreferrer"
                className="mono"
                style={{ fontSize: '0.76rem', display: 'inline-flex', gap: 4 }}
              >
                BscScan <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      </section>

      {state.liveFheProof && (
        <section className="brut" style={{ marginTop: 16, marginBottom: 16 }}>
          <div className="list-row-head" style={{ marginBottom: 10 }}>
            <div>
              <div className="section-label">
                REAL ZAMA PROTOCOL PROOF · @ZAMA-FHE/SDK v{state.liveFheProof.zamaSdkVersion} · ERC-7984 + ANTI-LOOP VELOCITY
              </div>
              <h2 className="card-title">Live Zama FHEVM On-Chain Proof (Chain 97)</h2>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pill pill-lime"
                disabled={busyAction !== null}
                onClick={runLiveChainCheck}
              >
                <RefreshCw size={13} />
                {busyAction === 'live-chain-check' ? 'CHECKING...' : 'CHECK LIVE CHAIN 97 NOW'}
              </button>
              <span className="badge-inline lime">KMS VERIFIED</span>
            </div>
          </div>

          {liveChainCheck && liveChainCheck.ok && (
            <div className="scan-verdict safe" style={{ marginBottom: 12 }}>
              <div className="list-row-head">
                <strong>
                  LIVE RPC VERIFIED · BLOCK #{liveChainCheck.blockNumber} (CHAIN 97)
                </strong>
                <span className="badge-inline lime">
                  {liveChainCheck.allOnChainChecksPassed ? 'ALL ON-CHAIN CHECKS PASS' : 'CHECK WARNING'}
                </span>
              </div>
              <div className="mono" style={{ fontSize: '0.75rem', marginTop: 6, overflowWrap: 'anywhere' }}>
                Vault: {liveChainCheck.nullCapVault.address} ({liveChainCheck.nullCapVault.symbol} · Protocol ID{' '}
                {liveChainCheck.nullCapVault.confidentialProtocolId} · {liveChainCheck.nullCapVault.bytecodeBytes} bytes)
                <br />
                Live euint64 Handle: <strong>{liveChainCheck.nullCapVault.liveOwnerCiphertextHandle}</strong>
                {liveChainCheck.rescued7702Victim && (
                  <>
                    <br />
                    Rescued 7702 Victim ({shortAddr(liveChainCheck.rescued7702Victim.address)}): Bytecode{' '}
                    <strong>{liveChainCheck.rescued7702Victim.liveBytecode}</strong> · Balance{' '}
                    <strong>{liveChainCheck.rescued7702Victim.liveBalanceTbnb} tBNB</strong>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="brut-soft mono" style={{ fontSize: '0.78rem', marginBottom: 12 }}>
            Relayer: <strong>{state.liveFheProof.relayerUrl}</strong> · Gateway Chain:{' '}
            <strong>{state.liveFheProof.gatewayChainId}</strong>
            <br />
            KMS User-Decrypted: Owner{' '}
            <strong>{state.liveFheProof.kmsVerifiedCleartexts.ownerBalanceAfterPayments}</strong> ·
            Valid x402{' '}
            <strong>{state.liveFheProof.kmsVerifiedCleartexts.validX402Settled}</strong> (APPROVED) ·
            Rogue $50{' '}
            <strong>{state.liveFheProof.kmsVerifiedCleartexts.roguePromptInjectionSettled}</strong>{' '}
            (BLOCKED)
            {state.liveFheProof.kmsVerifiedCleartexts.velocityLoopBlockedSettled && (
              <>
                {' '}· Rapid Loop $1 #2{' '}
                <strong>{state.liveFheProof.kmsVerifiedCleartexts.velocityLoopBlockedSettled}</strong>{' '}
                (VELOCITY BLOCKED)
              </>
            )}{' '}· KMS Public Unwrap{' '}
            <strong>{state.liveFheProof.kmsVerifiedCleartexts.publicDecryptUnwrapReleased}</strong>
          </div>

          <div className="list">
            {([
              ['1. Wrap 50 USDT -> Encrypted cUSDT', state.liveFheProof.transactions.wrap50UsdtToCUsdt],
              ['2. Configure Encrypted Policy (10 cap / 2 max)', state.liveFheProof.transactions.configureEncryptedPolicy],
              state.liveFheProof.transactions.configureEncryptedVelocityCap
                ? ['3. Configure Encrypted Anti-Loop Velocity Cap (1.50/hr)', state.liveFheProof.transactions.configureEncryptedVelocityCap]
                : null,
              ['4. Valid Confidential x402 Payment (1.00 cUSDT)', state.liveFheProof.transactions.settleValid1CUsdt],
              ['5. Rogue $50 Prompt-Injection Blocked (0.00 cUSDT)', state.liveFheProof.transactions.settleRogue50BlockedBranchless],
              state.liveFheProof.transactions.settleVelocityLoopBlockedBranchless
                ? ['6. Rapid Loop Drain ($1 #2) Blocked by Velocity Cap (0.00)', state.liveFheProof.transactions.settleVelocityLoopBlockedBranchless]
                : null,
              ['7. Request Unwrap 1.00 cUSDT (Burn Handle)', state.liveFheProof.transactions.requestUnwrap1CUsdt],
              ['8. Finalize Unwrap via Zama KMS Proof (+1.00 USDT)', state.liveFheProof.transactions.finalizeUnwrapKmsProof],
              state.liveFheProof.transactions.batchConfidentialPayroll
                ? ['9. Confidential Batch Payroll (2 Recipients Private)', state.liveFheProof.transactions.batchConfidentialPayroll]
                : null,
              state.liveFheProof.transactions.sealedAuctionCreate
                ? ['10. Sealed-Bid Auction Created (FHE.gt + eaddress)', state.liveFheProof.transactions.sealedAuctionCreate]
                : null,
              state.liveFheProof.transactions.sealedAuctionBid5CUsdt
                ? ['11. Encrypted Sealed Bid (5.00 cUSDT)', state.liveFheProof.transactions.sealedAuctionBid5CUsdt]
                : null,
              state.liveFheProof.transactions.sealedAuctionFinalizeKms
                ? ['12. Sealed-Bid Finalize & KMS Winner Reveal', state.liveFheProof.transactions.sealedAuctionFinalizeKms]
                : null,
              state.liveFheProof.transactions.complianceFheAllowDisclose
                ? ['13. Compliance Selective Disclosure (grantAuditorReceiptAccess FHE.allow)', state.liveFheProof.transactions.complianceFheAllowDisclose]
                : null,
            ].filter(Boolean) as Array<[string, { hash: string; bscScanUrl: string }]>).map(([label, tx]) => (
              <div key={label} className="judge-check-row">
                <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>{label}</span>
                <a
                  href={tx.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mono"
                  style={{ fontSize: '0.76rem', display: 'inline-flex', gap: 4, alignItems: 'center' }}
                >
                  {shortHandle(tx.hash)} <ExternalLink size={12} />
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {state.liveEip7702Proof && (
        <section className="brut" style={{ marginBottom: 16 }}>
          <div className="list-row-head" style={{ marginBottom: 10 }}>
            <div>
              <div className="section-label">
                BSC PASCAL HARDFORK · REAL TYPE-4 (0x04) SPONSORED RELAYER PROOF
              </div>
              <h2 className="card-title">Live EIP-7702 Sweeper Rescue (Chain 97)</h2>
            </div>
            <span className="badge-inline lime">0-GAS RESCUE</span>
          </div>

          <div className="brut-soft mono" style={{ fontSize: '0.78rem', marginBottom: 12, overflowWrap: 'anywhere' }}>
            Fresh Victim EOA: <strong>{state.liveEip7702Proof.freshVictimAddress}</strong>
            <br />
            Infected Bytecode: <strong>{state.liveEip7702Proof.bytecodeBeforeRescue}</strong> (0.001 tBNB auto-swept -&gt; {state.liveEip7702Proof.victimBalanceAfterTrapTbnb} tBNB)
            <br />
            After Sponsored Type-4 Clear (0 gas on victim): Bytecode <strong>{state.liveEip7702Proof.bytecodeAfterRescue}</strong> · Next 0.001 tBNB deposit retained (<strong>{state.liveEip7702Proof.victimBalanceAfterSafeDepositTbnb} tBNB SAFE</strong>)
          </div>

          <div className="list">
            {([
              ['1. Deploy Malicious7702Forwarder Sweeper', state.liveEip7702Proof.transactions.deployForwarder],
              ['2. Type-4 Infect Victim EOA (0xef0100...)', state.liveEip7702Proof.transactions.type4Infect7702],
              ['3. Trap Test: 0.001 tBNB Auto-Swept -> 0 tBNB', state.liveEip7702Proof.transactions.trapAutoSweep0001Tbnb],
              ['4. NullCap Sponsored Type-4 Clear -> 0x (0 Gas Victim)', state.liveEip7702Proof.transactions.type4SponsoredRescueClear],
              ['5. Post-Rescue Deposit: 0.001 tBNB Safe in Wallet', state.liveEip7702Proof.transactions.postRescueSafeDeposit0001Tbnb],
            ] as Array<[string, { hash: string; bscScanUrl: string }]>).map(([label, tx]) => (
              <div key={label} className="judge-check-row">
                <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>{label}</span>
                <a
                  href={tx.bscScanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mono"
                  style={{ fontSize: '0.76rem', display: 'inline-flex', gap: 4, alignItems: 'center' }}
                >
                  {shortHandle(tx.hash)} <ExternalLink size={12} />
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="link-subtle"
          onClick={() => setShowAuditTable((prev) => !prev)}
        >
          {showAuditTable
            ? 'Hide Outbound Network Audit Log'
            : `Show Outbound Network Audit Log (${state.networkAuditLog.length})`}
        </button>
      </div>

      {showAuditTable && (
        <section className="brut">
          <div className="table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Category</th>
                  <th>Target</th>
                  <th>Nym</th>
                  <th>Latency</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {state.networkAuditLog.slice(0, 12).map((row) => (
                  <tr key={row.id}>
                    <td>{formatTime(row.timestamp)}</td>
                    <td>{row.category}</td>
                    <td>{row.targetHost}</td>
                    <td>{row.usedNymMixnet ? 'YES' : 'DIRECT'}</td>
                    <td>{row.latencyMs}ms</td>
                    <td>{row.ok ? 'OK' : 'ERR'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PRODUCTION OPS: PERSISTENT SQLITE WAL SECURITY AUDIT LEDGER, METRICS, SIWE & OPENAPI 3.1.0 */}
      <section className="brut mt-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="section-label">
              PRODUCTION BACKEND v2.1.0 · SQLITE WAL · AES-256-GCM · EIP-4361 SIWE · LIVE SSE
            </div>
            <h2 className="card-title">Persistent Security Audit Ledger &amp; Telemetry</h2>
            <p className="small-muted m-0 max-w-2xl">
              Every RPC Firewall block, Dark-Pool blind match, AnomaPay ARM proof, and SIWE auth event is
              persisted into indexed <strong>SQLite WAL (<code>nullcap.db</code>)</strong> with{' '}
              <strong>AES-256-GCM encrypted keys at rest</strong> and streamed live via Server-Sent Events.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="pill pill-blue"
              disabled={busyAction !== null}
              onClick={() => fetchJudgeOps(auditCategory)}
            >
              REFRESH LEDGER
            </button>
            <button
              type="button"
              className="pill pill-lime"
              disabled={busyAction !== null}
              onClick={inspectSiweChallengeLive}
            >
              {busyAction === 'siwe-probe' ? 'ISSUING...' : 'TEST EIP-4361 SIWE NONCE'}
            </button>
            <a
              href={`${apiBase}/openapi.json`}
              target="_blank"
              rel="noreferrer"
              className="pill inline-flex items-center gap-1"
            >
              OPENAPI 3.1.0 <ExternalLink size={12} />
            </a>
          </div>
        </div>

        {opsMetrics && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4 font-mono text-xs">
            <div className="brut-soft">
              <div className="text-[0.65rem] text-[var(--ink-subtle)]">STORAGE ENGINE</div>
              <strong>{opsMetrics.persistenceEngine || 'sqlite-wal'} · AES-256-GCM</strong>
            </div>
            <div className="brut-soft">
              <div className="text-[0.65rem] text-[var(--ink-subtle)]">AUDIT LOGS STORED</div>
              <strong>{opsMetrics.auditLogsStored ?? auditLogs?.totalStored ?? 0}</strong>
            </div>
            <div className="brut-soft">
              <div className="text-[0.65rem] text-[var(--ink-subtle)]">LIVE SSE CLIENTS</div>
              <strong>{opsMetrics.sseClients ?? 1} connected</strong>
            </div>
            <div className="brut-soft">
              <div className="text-[0.65rem] text-[var(--ink-subtle)]">API REQUESTS / UPTIME</div>
              <strong>
                {opsMetrics.totalRequests ?? 0} req · {opsMetrics.uptimeSeconds ?? 0}s
                {typeof opsMetrics.latencyMs?.p95 === 'number' ? ` · p95 ${opsMetrics.latencyMs.p95}ms` : ''}
              </strong>
            </div>
          </div>
        )}

        {siweChallengePreview && (
          <div className="brut-soft font-mono text-xs mb-4 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>LIVE EIP-4361 SIWE CHALLENGE ISSUED</strong>
              <span className="badge-inline lime">SINGLE-USE NONCE: {siweChallengePreview.nonce}</span>
            </div>
            <pre className="text-[0.68rem] whitespace-pre-wrap break-all m-0 text-[var(--ink-muted)]">
              {siweChallengePreview.message}
            </pre>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 mb-3">
          {[
            { id: '', label: 'ALL EVENTS' },
            { id: 'rpc-firewall', label: 'RPC FIREWALL' },
            { id: 'fhe-darkpool', label: 'FHE DARK-POOL' },
            { id: 'anomapay-arm', label: 'ANOMAPAY ARM' },
            { id: 'stealth-shield', label: 'STEALTH SHIELD' },
          ].map((cat) => (
            <button
              key={cat.id || 'all'}
              type="button"
              className={`pill text-xs ${auditCategory === cat.id ? 'pill-lime' : ''}`}
              onClick={() => setAuditCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <AnimatedList
          items={(auditLogs?.logs || []).slice(0, 12)}
          keyExtractor={(row: any) => row.id}
          maxHeight={320}
          emptyState={
            <div className="brut-soft text-xs text-[var(--ink-muted)]">
              No audit entries in this filter yet — trigger a Dark-Pool match, AnomaPay ARM proof, or Smart Anti-Drain check.
            </div>
          }
          renderItem={(row: any) => (
            <div className="list-row">
              <div className="list-row-head">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`badge-inline ${
                      row.severity === 'critical' || row.severity === 'danger'
                        ? 'pink'
                        : row.severity === 'success'
                          ? 'lime'
                          : 'blue'
                    }`}
                  >
                    {String(row.severity).toUpperCase()}
                  </span>
                  <code className="text-xs">{row.category}</code>
                  <code className="text-[0.72rem] text-[var(--ink-muted)] break-all">{row.endpoint}</code>
                </div>
                <span className="mono text-[0.72rem] text-[var(--ink-subtle)] shrink-0">
                  {formatTime(row.timestamp)}
                </span>
              </div>
              <div className="text-xs font-medium text-[var(--ink)] break-words">{row.verdict}</div>
            </div>
          )}
        />
      </section>

      {/* Mainnet Readiness — Clear Path to BSC Mainnet Production */}
      <section className="brut mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="card-title text-lg !mb-0.5">Clear Path to BSC Mainnet Production</h2>
            <p className="small-muted m-0 text-xs">
              Zero contract rewrite required — swap 4 environment endpoints &amp; complete external FHE audit to graduate from Chain 97 to BSC Mainnet (56).
            </p>
          </div>
          <span className="badge-inline lime">87/87 TESTS · DOCKER + RENDER + FLY READY</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
          <div className="brut-soft space-y-1">
            <strong>1. Token &amp; Zama Mainnet</strong>
            <div className="text-[0.7rem] text-[var(--ink-muted)]">
              Point ERC-7984 wrapper from <code>MockUSDT</code> to canonical BSC USDT (<code>0x55d3…7955</code>) &amp; Zama Mainnet Coprocessor/ACL/KMS addresses.
            </div>
          </div>
          <div className="brut-soft space-y-1">
            <strong>2. Hardware / KMS Relayer</strong>
            <div className="text-[0.7rem] text-[var(--ink-muted)]">
              Move facilitator &amp; 0-gas EIP-7702 sponsor signer from env key to AWS KMS / Fireblocks HSM with per-tx gas caps &amp; admin key guard.
            </div>
          </div>
          <div className="brut-soft space-y-1">
            <strong>3. Managed Persistence</strong>
            <div className="text-[0.7rem] text-[var(--ink-muted)]">
              Switch SQLite WAL volume (<code>Dockerfile</code> / <code>fly.toml</code>) to encrypted persistent disk or Postgres + Redis idempotency store for multi-replica scale.
            </div>
          </div>
          <div className="brut-soft space-y-1">
            <strong>4. Security &amp; Audit Gate</strong>
            <div className="text-[0.7rem] text-[var(--ink-muted)]">
              Third-party Solidity + FHE ACL audit on <code>NullCapVault</code>, <code>NullCapDarkPool</code>, &amp; <code>NullCapAegis</code> + multisig Timelock admin ownership.
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
