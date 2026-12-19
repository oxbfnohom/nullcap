import { AppState } from './types';

/**
 * Verified read-only snapshot from live BNB Smart Chain Testnet (Chain ID 97) proofs.
 * Loaded ONLY when the live Express/Nym backend is unreachable (e.g. static Vercel preview
 * before VITE_API_BASE is connected to the Render/Fly Docker backend).
 */
export const VERIFIED_CHAIN97_SNAPSHOT: AppState = {
  network: {
    name: 'BNB Smart Chain Testnet (Chain 97)',
    chainId: 97,
    vaultAddress: '0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe',
    mockUsdtAddress: '0xE173004B83FC165f2623373A64b33832956a6506',
    executionMode: 'Verified Chain 97 Snapshot (Connect Render Backend for Live Nym & MCP)',
    zamaCoprocessor: {
      acl: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36',
      coprocessor: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08',
      kmsVerifier: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB',
      inputVerifier: '0xDd378841F0125656b97818d9d371e1027Df4c424',
      wrapperRegistry: '0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43',
      confidentialUsdcMock: '0xbD875FBC6048461f703691793049Da082CeF9e78',
    },
  },
  liveFheProof: {
    zamaSdkVersion: '3.9.2',
    erc7984Compliant: true,
    relayerUrl: 'https://relayer.testnet.zama.org',
    gatewayChainId: 10901,
    handles: {
      ownerBalanceAfterPayments:
        '0xca46a9849c4e936ff15eb6e25c22f6bc7ea25a6b79ff00000000000000610500',
      validReceiptSettledHandle:
        '0x0f6f0eaefd75ba329eb0bb17d16edce22818e0ae08ff00000000000000610500',
    },
    kmsVerifiedCleartexts: {
      ownerBalanceAfterPayments: '49.00 cUSDT',
      validX402Settled: '1.00 cUSDT',
      validX402Approved: true,
      roguePromptInjectionSettled: '0.00 cUSDT',
      roguePromptInjectionApproved: false,
      velocityLoopBlockedSettled: '0.00 cUSDT',
      velocityLoopBlockedApproved: false,
      publicDecryptUnwrapReleased: '+1.00 USDT',
      batchPayrollDistributed: '5.00 cUSDT (2 recipients private)',
      sealedAuctionWinningBid: '5.00 cUSDT',
      sealedAuctionWinner: '0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b',
    },
    transactions: {
      wrap50UsdtToCUsdt: {
        hash: '0x497221ac247d402b00e94489b629058da514c5495a85c9cc351289588522622d',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x497221ac247d402b00e94489b629058da514c5495a85c9cc351289588522622d',
      },
      configureEncryptedPolicy: {
        hash: '0x96411bc614a739e6b3ec2da732933205903309a30694af51b612f0cc55a43562',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x96411bc614a739e6b3ec2da732933205903309a30694af51b612f0cc55a43562',
      },
      configureEncryptedVelocityCap: {
        hash: '0x5d256fd63f6c7b3350544879113091565fb8145b9e697c001d999f16aef2b994',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x5d256fd63f6c7b3350544879113091565fb8145b9e697c001d999f16aef2b994',
      },
      settleValid1CUsdt: {
        hash: '0xeb557c95f68c702b6bf5b25fb9278f1664a6652d99c266c781dda3bb3454bd63',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xeb557c95f68c702b6bf5b25fb9278f1664a6652d99c266c781dda3bb3454bd63',
      },
      settleRogue50BlockedBranchless: {
        hash: '0x5a0ed1adba60cc5c02f2d12b6d507e9ef052bdb3576ba8ea791679d1d67c5928',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x5a0ed1adba60cc5c02f2d12b6d507e9ef052bdb3576ba8ea791679d1d67c5928',
      },
      settleVelocityLoopBlockedBranchless: {
        hash: '0xbcbd916576293b0231bfe7781da4656afbfa2b33dc87ec794c9d46587e3d9050',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xbcbd916576293b0231bfe7781da4656afbfa2b33dc87ec794c9d46587e3d9050',
      },
      requestUnwrap1CUsdt: {
        hash: '0x960c29e63d7718ba7ccba5ecba3d1f2f3a95c918532a76aa7c1fbbfe88d3f142',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x960c29e63d7718ba7ccba5ecba3d1f2f3a95c918532a76aa7c1fbbfe88d3f142',
      },
      finalizeUnwrapKmsProof: {
        hash: '0x3450c005bcd2ccc4f6ccfb21e8d97a290da5bb033895731fc0b6b397308f94b1',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x3450c005bcd2ccc4f6ccfb21e8d97a290da5bb033895731fc0b6b397308f94b1',
      },
      batchConfidentialPayroll: {
        hash: '0xd730d60f71c01c2864158f31a41bd89bbed0b2451d7066ec8fef08a7feaabe8e',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xd730d60f71c01c2864158f31a41bd89bbed0b2451d7066ec8fef08a7feaabe8e',
      },
      sealedAuctionCreate: {
        hash: '0xcea4504c656645f383239665c702cba93d3749d70a0f83f2ea97a4c5e91c15f1',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xcea4504c656645f383239665c702cba93d3749d70a0f83f2ea97a4c5e91c15f1',
      },
      sealedAuctionBid5CUsdt: {
        hash: '0x3bf1cfc2744cd71fcef9d89bfc9c4685ae04d2dc94f13ca46596bc90c0cc25d3',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x3bf1cfc2744cd71fcef9d89bfc9c4685ae04d2dc94f13ca46596bc90c0cc25d3',
      },
      sealedAuctionFinalizeKms: {
        hash: '0xde420ff51ad3596b52f33d5b4af3817130e1a19da67a030f6b61c80500ef3ff2',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xde420ff51ad3596b52f33d5b4af3817130e1a19da67a030f6b61c80500ef3ff2',
      },
      complianceFheAllowDisclose: {
        hash: '0xde698a89a69f63dc2e00e3658878423ec0e8bf919eab40882f34b678714261bc',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xde698a89a69f63dc2e00e3658878423ec0e8bf919eab40882f34b678714261bc',
      },
    },
  },
  liveEip7702Proof: {
    hardfork: 'Pascal (EIP-7702 Type-4 Native)',
    freshVictimAddress: '0x710BfD1B4EAf584348282D256079eAE01C7aDc3b',
    victimBscScanUrl:
      'https://testnet.bscscan.com/address/0x710BfD1B4EAf584348282D256079eAE01C7aDc3b',
    forwarderContract: {
      address: '0xdfdbc8f9561253ea8109639a8528f1dace91715e',
      bscScanUrl:
        'https://testnet.bscscan.com/address/0xdfdbc8f9561253ea8109639a8528f1dace91715e',
    },
    bytecodeBeforeRescue: '0xef0100dfdbc8f9561253ea8109639a8528f1dace91715e',
    bytecodeAfterRescue: '0x',
    victimBalanceAfterTrapTbnb: '0',
    victimBalanceDuringRescueTbnb: '0',
    victimBalanceAfterSafeDepositTbnb: '0.001',
    transactions: {
      deployForwarder: {
        hash: '0xfb5de68cc121375a6db68e2a4ed0e0bbaa5f63b03e51666b01dbb0b099d4e596',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xfb5de68cc121375a6db68e2a4ed0e0bbaa5f63b03e51666b01dbb0b099d4e596',
      },
      type4Infect7702: {
        hash: '0x30c3ce7e225c61d3ad6e88b80713c50c046429f1ff167a7f41906ae9d85a408e',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x30c3ce7e225c61d3ad6e88b80713c50c046429f1ff167a7f41906ae9d85a408e',
      },
      trapAutoSweep0001Tbnb: {
        hash: '0x2162b3ac50dec97fc230365f04c00bd052a317e77a7073e41979d8076e299c30',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x2162b3ac50dec97fc230365f04c00bd052a317e77a7073e41979d8076e299c30',
      },
      type4SponsoredRescueClear: {
        hash: '0x8564b0e87753f5d0af434e0f71bbcf09c5a84b38b3db513fbdf7342292fdb230',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0x8564b0e87753f5d0af434e0f71bbcf09c5a84b38b3db513fbdf7342292fdb230',
      },
      postRescueSafeDeposit0001Tbnb: {
        hash: '0xf4e88f4b74c57715ba4aeec78bb281a1440ee6e34a85ee4f629d081f2fd92712',
        bscScanUrl:
          'https://testnet.bscscan.com/tx/0xf4e88f4b74c57715ba4aeec78bb281a1440ee6e34a85ee4f629d081f2fd92712',
      },
    },
  },
  nym: {
    tunnelState: 'disconnected',
    daemonOnline: false,
    transportEngine: '@nymproject/mix-fetch (Connect Backend Server)',
    bscTestnetRpc: 'https://bsc-testnet-rpc.publicnode.com',
    directHostIp: null,
    nymExitIp: null,
    ipVerifiedDifferent: false,
    exitGatewayHint: 'Deploy render.yaml Docker backend to enable live Nym 5-Hop Exit IPR',
  },
  owner: {
    address: '0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b',
    publicUsdtPlain: '250.00 USDT',
    balancePlain: '49.00 cUSDT',
    balanceRaw: '49000000',
    balanceHandle: '0xca46a9849c4e936ff15eb6e25c22f6bc7ea25a6b79ff00000000000000610500',
  },
  merchant: {
    address: '0x102C98eB6a1B51B4977C3A8219644A44Ff4C6Abc',
    balancePlain: '1.00 cUSDT',
    balanceRaw: '1000000',
    balanceHandle: '0x0f6f0eaefd75ba329eb0bb17d16edce22818e0ae08ff00000000000000610500',
  },
  activeCardId: 'card-defi-sniper',
  cards: [
    {
      cardId: 'card-defi-sniper',
      owner: '0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b',
      agent: '0x4baD38d78982A67c2e9F3b5Ca85BDFe2A25403b1',
      agentLabel: 'defi-sniper.ai',
      active: true,
      budgetCapPlain: '10.00 cUSDT',
      maxPerCallPlain: '2.00 cUSDT',
      spentPlain: '1.00 cUSDT',
      remainingPlain: '9.00 cUSDT',
      spentPct: 10,
      expiresAt: Math.floor(Date.now() / 1000) + 86400 * 3,
      merchantAllowlistEnabled: true,
      eip7702GuardEnabled: true,
      blocked7702Attempts: 1,
      approvedCalls: 1,
      totalAttempts: 3,
      handles: {
        budgetCap: '0xcce1afff480ec64fa86337a02d87b3cab0f96048eaff00000000000000610500',
        maxPerCall: '0x55166ea4961bff5c87156175ea54f370934bef1383ff00000000000000610500',
        spent: '0x0f6f0eaefd75ba329eb0bb17d16edce22818e0ae08ff00000000000000610500',
      },
    },
  ],
  agentPolicy: {
    cardId: 'card-defi-sniper',
    owner: '0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b',
    agent: '0x4baD38d78982A67c2e9F3b5Ca85BDFe2A25403b1',
    agentLabel: 'defi-sniper.ai',
    active: true,
    budgetCapPlain: '10.00 cUSDT',
    maxPerCallPlain: '2.00 cUSDT',
    spentPlain: '1.00 cUSDT',
    remainingPlain: '9.00 cUSDT',
    spentPct: 10,
    expiresAt: Math.floor(Date.now() / 1000) + 86400 * 3,
    merchantAllowlistEnabled: true,
    eip7702GuardEnabled: true,
    blocked7702Attempts: 1,
    approvedCalls: 1,
    totalAttempts: 3,
    handles: {
      budgetCap: '0xcce1afff480ec64fa86337a02d87b3cab0f96048eaff00000000000000610500',
      maxPerCall: '0x55166ea4961bff5c87156175ea54f370934bef1383ff00000000000000610500',
      spent: '0x0f6f0eaefd75ba329eb0bb17d16edce22818e0ae08ff00000000000000610500',
    },
  },
  receipts: [],
  observerLogs: [],
  networkAuditLog: [],
};
