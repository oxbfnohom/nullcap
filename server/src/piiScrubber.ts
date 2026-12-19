export interface ScrubResult {
  scrubbedText: string;
  scrubbedHeaders: Record<string, string>;
  redactedCount: number;
  redactedCategories: string[];
}

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "x-api-key",
  "x-user-email",
  "x-client-ip",
  "x-forwarded-for",
  "x-agent-prompt",
  "x-reasoning",
]);

/**
 * Redacts PII, API secrets, private keys, wallet addresses, IPv4 hosts, and sensitive HTTP headers
 * before outbound x402 / Nym Mixnet dispatch.
 */
export function scrubX402Payload(text: string, headers: Record<string, string>): ScrubResult {
  const categories = new Set<string>();
  let redactedCount = 0;
  let scrubbedText = String(text || "");

  const rules: Array<[string, RegExp, string]> = [
    ["PRIVATE_KEY", /\b0x[a-fA-F0-9]{64}\b/g, "[REDACTED_PRIVATE_KEY]"],
    [
      "API_SECRET",
      /\b(?:sk-[a-zA-Z0-9_-]{16,}|ghp_[a-zA-Z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/gi,
      "[REDACTED_SECRET]",
    ],
    ["EMAIL_PII", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]"],
    ["WALLET_ADDRESS", /\b0x[a-fA-F0-9]{40}\b/g, "[REDACTED_WALLET]"],
    ["IPV4_HOST", /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[REDACTED_IP]"],
  ];

  for (const [cat, re, repl] of rules) {
    const m = scrubbedText.match(re);
    if (m && m.length > 0) {
      redactedCount += m.length;
      categories.add(cat);
      scrubbedText = scrubbedText.replace(re, repl);
    }
  }

  const scrubbedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (SENSITIVE_HEADER_KEYS.has(k.toLowerCase())) {
      redactedCount += 1;
      categories.add("SENSITIVE_HEADER");
      continue;
    }
    scrubbedHeaders[k] = v;
  }

  return {
    scrubbedText,
    scrubbedHeaders,
    redactedCount,
    redactedCategories: Array.from(categories),
  };
}
