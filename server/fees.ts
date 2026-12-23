import type {
  AccountPlanDefinition,
  AccountTier,
  MoMoNetwork,
  PlatformFeeConfig,
  SaleFeeBreakdown,
  WithdrawalFeeBreakdown,
} from '../src/types';

export const DEFAULT_FEE_CONFIG: PlatformFeeConfig = {
  fapshiCollectionFeePct: 3.0, // Fapshi standard 3% collection fee
  songPlatformProfitPct: 7.0, // Lungobay net profit on songs/EPs
  beatPlatformProfitPct: 12.0, // Lungobay net profit on producer beats
  ticketPlatformProfitPct: 8.0, // Lungobay net profit on live show tickets
  fapshiPayoutFeePct: 0.0, // Fapshi payout API fee (0% standard)
  mtnMomoFeePct: 1.5, // MTN MoMo cashout/operator fee
  orangeMomoFeePct: 1.5, // Orange Money cashout/operator fee
  platformPayoutFeePct: 0.0, // Optional extra platform withdrawal fee
  minPayoutXaf: 500,
  maxPayoutXaf: 500_000,
};

export const ACCOUNT_PLANS: Record<AccountTier, AccountPlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Account',
    monthlyPriceXaf: 0,
    maxUploads: 3,
    creatorCommissionDiscountPct: 0,
    buyerDiscountPct: 0,
    featuredPlacement: false,
    zeroPlatformWithdrawFee: false,
    highlights: [
      'Stream all Cameroon songs & beats in HD',
      'Buy tracks & license beats via Fapshi MoMo',
      'Upload up to 3 songs or beats in Creator Studio',
      'Permanent in-app library & unlimited re-downloads',
    ],
  },
  featured: {
    id: 'featured',
    name: 'Featured Account',
    monthlyPriceXaf: 5000,
    maxUploads: 25,
    creatorCommissionDiscountPct: 2,
    buyerDiscountPct: 0,
    featuredPlacement: true,
    zeroPlatformWithdrawFee: false,
    highlights: [
      'Featured Spotlight badge on profile & home feed',
      'Priority placement on Discover & Beats Store',
      'Upload up to 25 HD songs & beats into the database',
      '2% lower Lungobay platform fee on every sale',
    ],
  },
  gold: {
    id: 'gold',
    name: 'Gold Account',
    monthlyPriceXaf: 15000,
    maxUploads: null,
    creatorCommissionDiscountPct: 6,
    buyerDiscountPct: 10,
    featuredPlacement: true,
    zeroPlatformWithdrawFee: true,
    highlights: [
      'Gold Crown badge & #1 priority discovery placement',
      'Unlimited HD audio & beat uploads stored in database',
      'Lowest platform fee (up to 6% off) on every beat & song sale',
      '10% automatic Gold discount when buying songs & beats',
    ],
  },
};

export function getPlanForTier(tier?: string | null): AccountPlanDefinition {
  if (tier === 'gold') return ACCOUNT_PLANS.gold;
  if (tier === 'featured') return ACCOUNT_PLANS.featured;
  return ACCOUNT_PLANS.free;
}

export const MIX_SERVICE_PACKAGES: Record<
  'master_only' | 'two_track_mix' | 'full_stem_mix',
  { id: 'master_only' | 'two_track_mix' | 'full_stem_mix'; name: string; priceXaf: number; turnaround: string; desc: string }
> = {
  master_only: {
    id: 'master_only',
    name: 'Pro Stereo Mastering',
    priceXaf: 10000,
    turnaround: '24 Hours',
    desc: 'Submit your stereo WAV mix for analog EQ, loudness optimization (-9/-14 LUFS) & streaming-ready master.',
  },
  two_track_mix: {
    id: 'two_track_mix',
    name: '2-Track Vocal Mix & Master',
    priceXaf: 25000,
    turnaround: '48 Hours',
    desc: 'Beat + Vocal stems mixed by Lungobay engineers: pitch tuning, vocal chain, FX sends & full commercial master.',
  },
  full_stem_mix: {
    id: 'full_stem_mix',
    name: 'Full Multi-Track Stem Mix & Master',
    priceXaf: 50000,
    turnaround: '72 Hours',
    desc: 'Unlimited drum/instrument/vocal stems (ZIP/WAV): full balance, automation, analog master + clean & performance edits.',
  },
};

export function calculateSaleBreakdown(
  grossAmount: number,
  itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing',
  cfg: PlatformFeeConfig,
  creatorTier: AccountTier = 'free'
): SaleFeeBreakdown {
  const safeGross = Math.max(0, Math.round(grossAmount));
  const fapshiPct = Math.max(0, Math.min(25, Number(cfg.fapshiCollectionFeePct) || 0));

  // Platform subscriptions & Lungobay In-House Mix/Master services
  if (itemType === 'subscription' || itemType === 'mixing') {
    const fapshiCollectionFee = Math.round((safeGross * fapshiPct) / 100);
    if (itemType === 'mixing') {
      // 30% platform margin, 70% to studio engineer
      const platformProfit = Math.round((safeGross * 30) / 100);
      const creatorNetShare = Math.max(0, safeGross - fapshiCollectionFee - platformProfit);
      return {
        grossAmount: safeGross,
        fapshiCollectionFee,
        platformProfit,
        totalDeducted: fapshiCollectionFee + platformProfit,
        creatorNetShare,
        fapshiCollectionFeePct: fapshiPct,
        platformProfitPct: 30,
        creatorSharePct: Number(((creatorNetShare / Math.max(1, safeGross)) * 100).toFixed(2)),
      };
    }
    const platformProfit = Math.max(0, safeGross - fapshiCollectionFee);
    return {
      grossAmount: safeGross,
      fapshiCollectionFee,
      platformProfit,
      totalDeducted: safeGross,
      creatorNetShare: 0,
      fapshiCollectionFeePct: fapshiPct,
      platformProfitPct: Number((100 - fapshiPct).toFixed(2)),
      creatorSharePct: 0,
    };
  }

  const baseProfitPct = Math.max(
    0,
    Math.min(
      50,
      Number(
        itemType === 'beat'
          ? cfg.beatPlatformProfitPct
          : itemType === 'ticket'
            ? (cfg.ticketPlatformProfitPct ?? 8.0)
            : cfg.songPlatformProfitPct
      ) || 0
    )
  );
  const tierDiscount = getPlanForTier(creatorTier).creatorCommissionDiscountPct;
  const profitPct =
    creatorTier === 'gold'
      ? Number(Math.max(2, baseProfitPct * 0.5).toFixed(2))
      : Number(Math.max(2, baseProfitPct - tierDiscount).toFixed(2));

  const fapshiCollectionFee = Math.round((safeGross * fapshiPct) / 100);
  const platformProfit = Math.round((safeGross * profitPct) / 100);
  const totalDeducted = Math.min(safeGross, fapshiCollectionFee + platformProfit);
  const creatorNetShare = Math.max(0, safeGross - totalDeducted);
  const creatorSharePct = Number(Math.max(0, 100 - fapshiPct - profitPct).toFixed(2));

  return {
    grossAmount: safeGross,
    fapshiCollectionFee,
    platformProfit,
    totalDeducted,
    creatorNetShare,
    fapshiCollectionFeePct: fapshiPct,
    platformProfitPct: profitPct,
    creatorSharePct,
  };
}

export function calculateWithdrawalBreakdown(
  requestedAmount: number,
  network: MoMoNetwork,
  cfg: PlatformFeeConfig,
  creatorTier: AccountTier = 'free'
): WithdrawalFeeBreakdown {
  const safeRequested = Math.max(0, Math.round(requestedAmount));
  const fapshiPct = Math.max(0, Math.min(20, Number(cfg.fapshiPayoutFeePct) || 0));
  const momoPct = Math.max(
    0,
    Math.min(20, Number(network === 'orange' ? cfg.orangeMomoFeePct : cfg.mtnMomoFeePct) || 0)
  );
  const rawPlatformPct = Math.max(0, Math.min(20, Number(cfg.platformPayoutFeePct) || 0));
  const platformPct = creatorTier === 'gold' ? 0 : rawPlatformPct;

  const fapshiPayoutFee = Math.round((safeRequested * fapshiPct) / 100);
  const momoOperatorFee = Math.round((safeRequested * momoPct) / 100);
  const platformWithdrawalFee = Math.round((safeRequested * platformPct) / 100);
  const totalFees = fapshiPayoutFee + momoOperatorFee + platformWithdrawalFee;
  const netPayoutAmount = Math.max(0, safeRequested - totalFees);

  return {
    requestedAmount: safeRequested,
    fapshiPayoutFee,
    momoOperatorFee,
    platformWithdrawalFee,
    totalFees,
    netPayoutAmount,
    fapshiPayoutFeePct: fapshiPct,
    momoOperatorFeePct: momoPct,
    platformWithdrawalFeePct: platformPct,
  };
}
