export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<any>;
  on?: (event: string, listener: (...args: any[]) => void) => void;
  removeListener?: (event: string, listener: (...args: any[]) => void) => void;
  isMetaMask?: boolean;
  isRabby?: boolean;
  isOkxWallet?: boolean;
  isOKExWallet?: boolean;
  isTrust?: boolean;
  isTrustWallet?: boolean;
  isCoinbaseWallet?: boolean;
  isBraveWallet?: boolean;
  isPhantom?: boolean;
  isBitKeep?: boolean;
  isBitget?: boolean;
  isBinance?: boolean;
  isTokenPocket?: boolean;
  isSafePal?: boolean;
  providers?: Eip1193Provider[];
}

export interface DiscoveredWallet {
  id: string;
  name: string;
  rdns: string;
  iconDataUrl?: string;
  badgeColor: string;
  provider: Eip1193Provider;
  source: 'eip6963' | 'injected';
}

export interface PopularWalletMeta {
  id: string;
  name: string;
  rdnsHints: string[];
  accent: string;
  installUrl: string;
  mobileDeepLink: (dappUrl: string) => string;
}

export const POPULAR_BNB_WALLETS: PopularWalletMeta[] = [
  {
    id: 'metamask',
    name: 'MetaMask',
    rdnsHints: ['io.metamask', 'io.metamask.flask', 'io.metamask.mmi'],
    accent: '#f6851b',
    installUrl: 'https://metamask.io/download/',
    mobileDeepLink: (url) => `https://metamask.app.link/dapp/${url.replace(/^https?:\/\//i, '')}`,
  },
  {
    id: 'rabby',
    name: 'Rabby Wallet',
    rdnsHints: ['io.rabby'],
    accent: '#7084ff',
    installUrl: 'https://rabby.io/',
    mobileDeepLink: () => 'https://rabby.io/',
  },
  {
    id: 'okx',
    name: 'OKX Wallet',
    rdnsHints: ['com.okex.wallet'],
    accent: '#cbd5e1',
    installUrl: 'https://www.okx.com/web3',
    mobileDeepLink: (url) => `https://www.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(url)}`)}`,
  },
  {
    id: 'trust',
    name: 'Trust Wallet',
    rdnsHints: ['com.trustwallet.app'],
    accent: '#3375bb',
    installUrl: 'https://trustwallet.com/download',
    mobileDeepLink: (url) => `https://link.trustwallet.com/open_url?coin_id=20000714&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'binance',
    name: 'Binance Wallet',
    rdnsHints: ['com.binance.wallet', 'com.binance.w3w'],
    accent: '#f0b90b',
    installUrl: 'https://www.binance.com/en/web3wallet',
    mobileDeepLink: () => 'https://www.binance.com/en/web3wallet',
  },
  {
    id: 'coinbase',
    name: 'Coinbase Wallet',
    rdnsHints: ['com.coinbase.wallet'],
    accent: '#0052ff',
    installUrl: 'https://www.coinbase.com/wallet/downloads',
    mobileDeepLink: (url) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}`,
  },
  {
    id: 'bitget',
    name: 'Bitget Wallet',
    rdnsHints: ['com.bitget.web3', 'com.bitkeep.wallet'],
    accent: '#00f0ff',
    installUrl: 'https://web3.bitget.com/en/wallet-download',
    mobileDeepLink: (url) => `https://bkcode.vip?action=dapp&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'phantom',
    name: 'Phantom',
    rdnsHints: ['app.phantom'],
    accent: '#ab9ff2',
    installUrl: 'https://phantom.app/download',
    mobileDeepLink: (url) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}`,
  },
];

function inferInjectedWalletMeta(provider: Eip1193Provider): { id: string; name: string; rdns: string; badgeColor: string } {
  if (provider.isRabby) return { id: 'rabby', name: 'Rabby Wallet', rdns: 'io.rabby', badgeColor: '#7084ff' };
  if (provider.isOkxWallet || provider.isOKExWallet) return { id: 'okx', name: 'OKX Wallet', rdns: 'com.okex.wallet', badgeColor: '#cbd5e1' };
  if (provider.isTrust || provider.isTrustWallet) return { id: 'trust', name: 'Trust Wallet', rdns: 'com.trustwallet.app', badgeColor: '#3375bb' };
  if (provider.isBinance) return { id: 'binance', name: 'Binance Wallet', rdns: 'com.binance.wallet', badgeColor: '#f0b90b' };
  if (provider.isCoinbaseWallet) return { id: 'coinbase', name: 'Coinbase Wallet', rdns: 'com.coinbase.wallet', badgeColor: '#0052ff' };
  if (provider.isBitKeep || provider.isBitget) return { id: 'bitget', name: 'Bitget Wallet', rdns: 'com.bitget.web3', badgeColor: '#00f0ff' };
  if (provider.isPhantom) return { id: 'phantom', name: 'Phantom', rdns: 'app.phantom', badgeColor: '#ab9ff2' };
  if (provider.isBraveWallet) return { id: 'brave', name: 'Brave Wallet', rdns: 'com.brave.wallet', badgeColor: '#fb542b' };
  if (provider.isTokenPocket) return { id: 'tokenpocket', name: 'TokenPocket', rdns: 'pro.tokenpocket', badgeColor: '#2980fe' };
  if (provider.isSafePal) return { id: 'safepal', name: 'SafePal', rdns: 'io.safepal', badgeColor: '#4a21ef' };
  if (provider.isMetaMask) return { id: 'metamask', name: 'MetaMask', rdns: 'io.metamask', badgeColor: '#f6851b' };
  return { id: 'browser-wallet', name: 'Browser EVM Wallet', rdns: 'injected.ethereum', badgeColor: '#0ea5e9' };
}

/**
 * Discovers ALL EVM wallets installed in the browser via:
 * 1) EIP-6963 standard (`eip6963:announceProvider` / `eip6963:requestProvider`)
 * 2) Legacy injected globals (`window.ethereum.providers`, `window.okxwallet`,
 *    `window.trustwallet`, `window.bitkeep.ethereum`, `window.phantom.ethereum`,
 *    `window.binancew3w.ethereum`, `window.coinbaseWalletExtension`, `window.ethereum`)
 */
export function subscribeWalletProviders(onUpdate: (wallets: DiscoveredWallet[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const byKey = new Map<string, DiscoveredWallet>();
  const seenProviders = new Set<Eip1193Provider>();

  const emit = () => {
    const list = Array.from(byKey.values()).sort((a, b) => {
      if (a.source !== b.source) return a.source === 'eip6963' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    onUpdate(list);
  };

  const addWallet = (w: DiscoveredWallet) => {
    if (!w.provider || typeof w.provider.request !== 'function') return;
    if (seenProviders.has(w.provider)) return;
    const key = (w.rdns || w.id || w.name).toLowerCase();
    if (byKey.has(key) && byKey.get(key)!.source === 'eip6963' && w.source !== 'eip6963') {
      return;
    }
    seenProviders.add(w.provider);
    byKey.set(key, w);
    emit();
  };

  const onAnnounce = (event: Event) => {
    const detail = (event as CustomEvent)?.detail;
    if (!detail?.provider || !detail?.info) return;
    const rdns = String(detail.info.rdns || detail.info.uuid || detail.info.name || 'eip6963');
    const popular = POPULAR_BNB_WALLETS.find((p) =>
      p.rdnsHints.some((hint) => rdns.toLowerCase().includes(hint))
    );
    addWallet({
      id: popular?.id || rdns,
      name: String(detail.info.name || popular?.name || 'EVM Wallet'),
      rdns,
      iconDataUrl: typeof detail.info.icon === 'string' ? detail.info.icon : undefined,
      badgeColor: popular?.accent || '#38bdf8',
      provider: detail.provider as Eip1193Provider,
      source: 'eip6963',
    });
  };

  window.addEventListener('eip6963:announceProvider', onAnnounce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));

  const scanLegacyGlobals = () => {
    const w = window as any;
    const candidates: Array<{ provider: Eip1193Provider; override?: { id: string; name: string; rdns: string; badgeColor: string } }> = [];

    if (Array.isArray(w.ethereum?.providers)) {
      for (const p of w.ethereum.providers) {
        if (p && typeof p.request === 'function') candidates.push({ provider: p });
      }
    }
    if (w.okxwallet && typeof w.okxwallet.request === 'function') {
      candidates.push({ provider: w.okxwallet, override: { id: 'okx', name: 'OKX Wallet', rdns: 'com.okex.wallet', badgeColor: '#cbd5e1' } });
    }
    if (w.trustwallet && typeof w.trustwallet.request === 'function') {
      candidates.push({ provider: w.trustwallet, override: { id: 'trust', name: 'Trust Wallet', rdns: 'com.trustwallet.app', badgeColor: '#3375bb' } });
    }
    if (w.bitkeep?.ethereum && typeof w.bitkeep.ethereum.request === 'function') {
      candidates.push({ provider: w.bitkeep.ethereum, override: { id: 'bitget', name: 'Bitget Wallet', rdns: 'com.bitget.web3', badgeColor: '#00f0ff' } });
    }
    if (w.phantom?.ethereum && typeof w.phantom.ethereum.request === 'function') {
      candidates.push({ provider: w.phantom.ethereum, override: { id: 'phantom', name: 'Phantom', rdns: 'app.phantom', badgeColor: '#ab9ff2' } });
    }
    if (w.binancew3w?.ethereum && typeof w.binancew3w.request !== 'function' && typeof w.binancew3w.ethereum.request === 'function') {
      candidates.push({ provider: w.binancew3w.ethereum, override: { id: 'binance', name: 'Binance Wallet', rdns: 'com.binance.wallet', badgeColor: '#f0b90b' } });
    } else if (w.BinanceChain && typeof w.BinanceChain.request === 'function') {
      candidates.push({ provider: w.BinanceChain, override: { id: 'binance', name: 'Binance Wallet', rdns: 'com.binance.wallet', badgeColor: '#f0b90b' } });
    }
    if (w.coinbaseWalletExtension && typeof w.coinbaseWalletExtension.request === 'function') {
      candidates.push({ provider: w.coinbaseWalletExtension, override: { id: 'coinbase', name: 'Coinbase Wallet', rdns: 'com.coinbase.wallet', badgeColor: '#0052ff' } });
    }
    if (w.ethereum && typeof w.ethereum.request === 'function') {
      candidates.push({ provider: w.ethereum });
    }

    for (const c of candidates) {
      const meta = c.override || inferInjectedWalletMeta(c.provider);
      addWallet({
        ...meta,
        provider: c.provider,
        source: 'injected',
      });
    }
  };

  // Run immediately and once more after 350ms for async extensions
  scanLegacyGlobals();
  const lateTimer = window.setTimeout(() => {
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    scanLegacyGlobals();
  }, 350);

  return () => {
    window.removeEventListener('eip6963:announceProvider', onAnnounce);
    window.clearTimeout(lateTimer);
  };
}

/**
 * Ensures the connected wallet is on BNB Smart Chain Testnet (Chain ID 97 / 0x61),
 * adding the chain automatically if error 4902 / unrecognized chain occurs.
 */
export async function switchOrAddBscTestnet(provider: Eip1193Provider): Promise<void> {
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x61' }],
    });
  } catch (err: any) {
    const code = err?.code ?? err?.data?.originalError?.code;
    const msg = String(err?.message || '').toLowerCase();
    if (code === 4902 || msg.includes('unrecognized chain') || msg.includes('not been added') || msg.includes('unknown chain')) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0x61',
            chainName: 'BNB Smart Chain Testnet',
            nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
            rpcUrls: ['https://bsc-testnet-rpc.publicnode.com'],
            blockExplorerUrls: ['https://testnet.bscscan.com'],
          },
        ],
      });
    }
  }
}
