import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Link2, Terminal } from 'lucide-react';
import { FRAMER_EASE, SPRING_SNAPPY } from '../MotionPrimitives';
import { BACKEND_STANDBY_MESSAGE, readJsonSafe } from '../utils/safeFetch';

export type McpAgentId = 'claude-code' | 'codex' | 'hermes' | 'other';
type OtherFormatId = 'http-json' | 'stdio-bridge' | 'direct-api';

interface AgentProfile {
  id: McpAgentId;
  name: string;
  subtitle: string;
  badge: string;
  accent: string;
  configPath: string;
  copyLabel: string;
  stepHint: string;
  logo: React.ReactNode;
  buildConfig: (endpointUrl: string, otherFormat: OtherFormatId) => string;
}

/* 100% Official Brand Marks: Claude (Anthropic), OpenAI (Codex), Hermes (NousResearch), MCP (Other Agents) */
function OfficialClaudeLogo({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        fill="#D97757"
        d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"
      />
    </svg>
  );
}

function OfficialOpenAiLogo({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22.282 9.821a6 6 0 0 0-.516-4.91a6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9a6.05 6.05 0 0 0 .743 7.097a5.98 5.98 0 0 0 .51 4.911a6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206a6 6 0 0 0 3.997-2.9a6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081l4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085l4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354l-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023l-.141-.085l-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365l2.602-1.5l2.607 1.5v2.999l-2.597 1.5l-2.607-1.5Z" />
    </svg>
  );
}

function OfficialHermesLogo({ size = 30 }: { size?: number }) {
  return (
    <>
      <img
        src="/logos/hermes-dark.png"
        alt="Hermes Agent"
        width={size}
        height={size}
        className="rb-hermes-img rb-hermes-dark"
        draggable={false}
      />
      <img
        src="/logos/hermes-light.png"
        alt="Hermes Agent"
        width={size}
        height={size}
        className="rb-hermes-img rb-hermes-light"
        draggable={false}
      />
    </>
  );
}

function OfficialMcpLogo({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#0ea5e9" aria-hidden="true">
      <path d="M13.85 0a4.16 4.16 0 0 0-2.95 1.217L1.456 10.66a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l9.442-9.442a2.49 2.49 0 0 1 3.541 0 2.49 2.49 0 0 1 0 3.541L8.59 12.97l-.1.1a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l.1-.098 7.03-7.034a2.49 2.49 0 0 1 3.542 0l.049.05a2.49 2.49 0 0 1 0 3.54l-8.54 8.54a1.96 1.96 0 0 0 0 2.755l1.753 1.753a.835.835 0 0 0 1.18 0 .835.835 0 0 0 0-1.18l-1.753-1.753a.266.266 0 0 1 0-.394l8.54-8.54a4.185 4.185 0 0 0 0-5.9l-.05-.05a4.16 4.16 0 0 0-2.95-1.218c-.2 0-.401.02-.6.048a4.17 4.17 0 0 0-1.17-3.552A4.16 4.16 0 0 0 13.85 0m0 3.333a.84.84 0 0 0-.59.245L6.275 10.56a4.186 4.186 0 0 0 0 5.902 4.186 4.186 0 0 0 5.902 0L19.16 9.48a.835.835 0 0 0 0-1.18.835.835 0 0 0-1.18 0l-6.985 6.984a2.49 2.49 0 0 1-3.54 0 2.49 2.49 0 0 1 0-3.54l6.983-6.985a.835.835 0 0 0 0-1.18.84.84 0 0 0-.59-.245" />
    </svg>
  );
}

export function AgentLogoStrip() {
  return (
    <div className="rb-logo-strip" aria-hidden="true">
      <span className="rb-logo-chip" title="Claude Code">
        <OfficialClaudeLogo size={15} />
      </span>
      <span className="rb-logo-chip" title="OpenAI Codex">
        <OfficialOpenAiLogo size={15} />
      </span>
      <span className="rb-logo-chip" title="Hermes Agent">
        <OfficialHermesLogo size={22} />
      </span>
      <span className="rb-logo-chip" title="Other MCP Agents">
        <OfficialMcpLogo size={15} />
      </span>
    </div>
  );
}

const OTHER_FORMATS: Array<{ id: OtherFormatId; label: string; path: string; hint: string }> = [
  {
    id: 'http-json',
    label: 'HTTP JSON (Cursor · Windsurf · VS Code · Cline · Zed)',
    path: 'mcp.json / mcp_config.json',
    hint: 'Works out-of-the-box with Cursor, Windsurf, VS Code Copilot, Cline, Zed, Antigravity & any Streamable HTTP MCP client.',
  },
  {
    id: 'stdio-bridge',
    label: 'Stdio Bridge (Claude Desktop · Stdio-Only Agents)',
    path: 'claude_desktop_config.json / stdio mcpServers',
    hint: 'Zero-install remote bridge via npx mcp-remote for Claude Desktop and any agent that only accepts stdio MCP servers.',
  },
  {
    id: 'direct-api',
    label: 'Direct JSON-RPC (LangChain · CrewAI · ElizaOS · Custom)',
    path: 'POST Streamable HTTP (MCP 2025-03-26)',
    hint: 'Call any of the 22 NullCap tools directly from LangChain, CrewAI, ElizaOS, OpenClaw, n8n, or your own custom agent.',
  },
];

const AGENT_PROFILES: AgentProfile[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    subtitle: 'Anthropic CLI',
    badge: '1-LINE CLI',
    accent: '#D97757',
    configPath: 'Terminal (Claude Code CLI)',
    copyLabel: 'Copy Claude Code Cmd',
    stepHint: 'Paste into your terminal once — Claude Code instantly loads all 22 NullCap anti-drain, revoke & FHE tools.',
    logo: <OfficialClaudeLogo size={21} />,
    buildConfig: (url) => `claude mcp add --transport http nullcap ${url}`,
  },
  {
    id: 'codex',
    name: 'Codex',
    subtitle: 'OpenAI Agent',
    badge: 'TOML / CLI',
    accent: '#10b981',
    configPath: '~/.codex/config.toml',
    copyLabel: 'Copy Codex Config',
    stepHint: 'Paste into ~/.codex/config.toml (or run: codex mcp add nullcap --url ' + '...' + ') to arm OpenAI Codex with NullCap.',
    logo: <OfficialOpenAiLogo size={21} />,
    buildConfig: (url) =>
      `# Add to ~/.codex/config.toml (or run: codex mcp add nullcap --url ${url})\n[mcp_servers.nullcap]\nurl = "${url}"\nenabled = true`,
  },
  {
    id: 'hermes',
    name: 'Hermes',
    subtitle: 'NousResearch',
    badge: 'YAML / MCP',
    accent: '#d97706',
    configPath: '~/.hermes/config.yaml',
    copyLabel: 'Copy Hermes Config',
    stepHint: 'Add under mcp_servers in ~/.hermes/config.yaml so Hermes Agent automatically scans scams & revokes wallet drainers.',
    logo: <OfficialHermesLogo size={32} />,
    buildConfig: (url) =>
      `mcp_servers:\n  nullcap:\n    url: "${url}"\n    transport: "streamable-http"\n    tools:\n      - nullcap_smart_antidrain\n      - nullcap_pay_x402`,
  },
  {
    id: 'other',
    name: 'Other',
    subtitle: 'All MCP Agents',
    badge: 'UNIVERSAL',
    accent: '#0ea5e9',
    configPath: 'Universal MCP (Every Other AI Agent)',
    copyLabel: 'Copy Universal Config',
    stepHint: 'Compatible with Cursor, Windsurf, Claude Desktop, VS Code, Cline, Zed, Antigravity, LangChain, CrewAI, ElizaOS & any MCP agent.',
    logo: <OfficialMcpLogo size={21} />,
    buildConfig: (url, format) => {
      if (format === 'stdio-bridge') {
        return JSON.stringify(
          {
            mcpServers: {
              nullcap: {
                command: 'npx',
                args: ['-y', 'mcp-remote', url],
              },
            },
          },
          null,
          2
        );
      }
      if (format === 'direct-api') {
        return `curl -X POST "${url}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"nullcap_smart_antidrain","arguments":{"input":"https://pancakeswap.finance"}}}'`;
      }
      return JSON.stringify(
        {
          mcpServers: {
            nullcap: {
              url,
            },
          },
        },
        null,
        2
      );
    },
  },
];

const QUICK_PROMPTS = [
  {
    id: 'prompt-scam',
    label: 'Scan Scam Link',
    text: 'Use nullcap_smart_antidrain to check if https://p\u0430ncakeswap.finance is a phishing scam before I connect my wallet.',
  },
  {
    id: 'prompt-revoke',
    label: 'Scan Wallet & Revoke',
    text: 'Use nullcap_smart_antidrain with autoRevoke=true on my wallet 0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b to detect EIP-7702 drainers and prepare revoke transactions.',
  },
];

export interface McpConnectHubProps {
  endpointUrl: string;
  apiBase: string;
}

export function McpConnectHub({ endpointUrl, apiBase }: McpConnectHubProps) {
  const [selectedId, setSelectedId] = useState<McpAgentId>('claude-code');
  const [otherFormat, setOtherFormat] = useState<OtherFormatId>('http-json');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinging, setPinging] = useState<boolean>(false);
  const [pingStatus, setPingStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const activeAgent = useMemo(
    () => AGENT_PROFILES.find((a) => a.id === selectedId) || AGENT_PROFILES[0],
    [selectedId]
  );

  const activeOtherMeta = useMemo(
    () => OTHER_FORMATS.find((f) => f.id === otherFormat) || OTHER_FORMATS[0],
    [otherFormat]
  );

  const configSnippet = useMemo(
    () => activeAgent.buildConfig(endpointUrl, otherFormat),
    [activeAgent, endpointUrl, otherFormat]
  );

  const displayConfigPath =
    activeAgent.id === 'other' ? activeOtherMeta.path : activeAgent.configPath;
  const displayHint =
    activeAgent.id === 'other'
      ? activeOtherMeta.hint
      : activeAgent.id === 'codex'
        ? `Paste into ~/.codex/config.toml (or run: codex mcp add nullcap --url ${endpointUrl}) to arm OpenAI Codex.`
        : activeAgent.stepHint;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTestLive = async () => {
    const isLocalHost =
      typeof window !== 'undefined' && /localhost|127\.0\.0\.1/.test(window.location.hostname);
    if (!apiBase && !isLocalHost) {
      setPingStatus({ ok: false, text: BACKEND_STANDBY_MESSAGE });
      return;
    }
    setPinging(true);
    try {
      const res = await fetch(`${apiBase}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      const data = await readJsonSafe<any>(res);
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
      const count = data?.result?.tools?.length ?? 0;
      setPingStatus({
        ok: true,
        text: `LIVE · ${count} MCP Tools Ready (incl. nullcap_smart_antidrain)`,
      });
    } catch (err: any) {
      setPingStatus({
        ok: false,
        text: err?.message || 'MCP server unreachable',
      });
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <div className="section-label">
            UNIVERSAL MCP (SPEC 2025-03-26 · 22 TOOLS · 1-CALL SCAN &amp; REVOKE)
          </div>
          <h2 className="card-title !mb-0.5">Connect Any AI Agent in 1 Click</h2>
          <p className="small-muted m-0 text-xs">
            Choose <strong>Claude Code</strong>, <strong>OpenAI Codex</strong>, <strong>Hermes</strong>, or <strong>Other</strong> — copy once and your AI agent can scan scams &amp; revoke drainers directly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="pill"
            onClick={() => handleCopy('endpoint-url', endpointUrl)}
            style={{ padding: '5px 10px', fontSize: '0.72rem' }}
          >
            {copiedId === 'endpoint-url' ? <Check size={12} style={{ color: 'var(--green-fg)' }} /> : <Link2 size={12} />}
            {copiedId === 'endpoint-url' ? 'Copied URL' : 'Copy MCP URL'}
          </button>
          <button
            type="button"
            className="pill pill-blue"
            disabled={pinging}
            onClick={handleTestLive}
            style={{ padding: '5px 10px', fontSize: '0.72rem' }}
          >
            <Terminal size={12} />
            {pinging ? 'Testing...' : 'Ping Live MCP'}
          </button>
        </div>
      </div>

      {/* 4 Official Agent Brand Cards (Claude Code · Codex · Hermes · Other) */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
        role="tablist"
        aria-label="Choose AI Agent Platform"
      >
        {AGENT_PROFILES.map((agent) => {
          const isSelected = agent.id === activeAgent.id;
          return (
            <motion.button
              key={agent.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedId(agent.id)}
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className={`rb-agent-tile ${isSelected ? 'active' : ''}`}
              style={{ '--agent-accent': agent.accent } as React.CSSProperties}
            >
              <div className="rb-agent-icon">{agent.logo}</div>
              <div className="min-w-0 text-left">
                <div className="text-[0.82rem] font-semibold leading-tight text-[var(--ink)] truncate">
                  {agent.name}
                </div>
                <div className="text-[0.68rem] text-[var(--ink-muted)] leading-tight truncate mt-0.5">
                  {agent.subtitle}
                </div>
                <div className="font-mono text-[0.58rem] uppercase tracking-wider text-[var(--ink-subtle)] mt-1">
                  {agent.badge}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Selected Agent Copy-Ready Config Panel */}
      <motion.div
        key={`${activeAgent.id}-${activeAgent.id === 'other' ? otherFormat : 'main'}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: FRAMER_EASE }}
        className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-2)]/70 p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="rb-agent-icon !w-8 !h-8">{activeAgent.logo}</span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--ink)] truncate">
                {activeAgent.name} · {activeAgent.subtitle}
              </div>
              <div className="font-mono text-[0.68rem] text-[var(--ink-muted)] truncate">
                {displayConfigPath}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="pill pill-lime"
            style={{ padding: '6px 13px', fontSize: '0.74rem' }}
            onClick={() => handleCopy(`cfg-${activeAgent.id}-${otherFormat}`, configSnippet)}
          >
            {copiedId === `cfg-${activeAgent.id}-${otherFormat}` ? <Check size={13} /> : <Copy size={13} />}
            {copiedId === `cfg-${activeAgent.id}-${otherFormat}` ? 'Copied!' : activeAgent.copyLabel}
          </button>
        </div>

        {/* Universal Format Switcher inside "Other" so literally ANY AI agent works */}
        {activeAgent.id === 'other' && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Universal MCP format">
            {OTHER_FORMATS.map((fmt) => {
              const active = fmt.id === otherFormat;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setOtherFormat(fmt.id)}
                  className={`pill ${active ? 'pill-blue' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '0.69rem' }}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>
        )}

        <pre className="code-block !m-0" style={{ fontSize: '0.75rem' }}>
          {configSnippet}
        </pre>

        <div className="text-[0.73rem] text-[var(--ink-muted)] leading-relaxed">
          {displayHint}
        </div>

        {pingStatus && (
          <div
            className="rounded-lg px-2.5 py-1.5 font-mono text-[0.71rem] font-semibold"
            style={{
              background: pingStatus.ok ? 'var(--green-bg)' : 'var(--pink-bg)',
              border: `1px solid ${pingStatus.ok ? 'var(--green-border)' : 'var(--pink-border)'}`,
              color: pingStatus.ok ? 'var(--green-fg)' : 'var(--pink-fg)',
            }}
          >
            {pingStatus.ok ? `✓ ${pingStatus.text}` : `! ${pingStatus.text}`}
          </div>
        )}
      </motion.div>

      {/* Ready-to-Paste Prompts for Users */}
      <div className="space-y-1.5">
        <div className="font-mono text-[0.66rem] uppercase tracking-wider text-[var(--ink-subtle)]">
          Copy a Prompt to Try Right After Connecting
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleCopy(p.id, p.text)}
              className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface-solid)] px-3 py-2 text-left transition-colors hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-mono text-[0.66rem] uppercase tracking-wider text-[var(--ink-subtle)]">
                  {p.label}
                </div>
                <div className="text-[0.72rem] text-[var(--ink-muted)] line-clamp-2 mt-0.5">
                  &ldquo;{p.text}&rdquo;
                </div>
              </div>
              <span className="shrink-0 mt-0.5 text-[var(--ink-muted)]">
                {copiedId === p.id ? <Check size={13} style={{ color: 'var(--green-fg)' }} /> : <Copy size={13} />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
