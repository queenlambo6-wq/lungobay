import type {
  MoMoNetwork,
  PlatformFeeConfig,
  SaleFeeBreakdown,
  WithdrawalFeeBreakdown,
} from '../src/types';

export const DEFAULT_FEE_CONFIG: PlatformFeeConfig = {
  fapshiCollectionFeePct: 3.0, // Fapshi standard 3% collection fee
  songPlatformProfitPct: 7.0, // Lungobay net profit on songs/EPs (total 10% deducted -> 90% to artist)
  beatPlatformProfitPct: 12.0, // Lungobay net profit on producer beats (total 15% deducted -> 85% to producer)
  fapshiPayoutFeePct: 0.0, // Fapshi payout API fee (0% standard, configurable)
  mtnMomoFeePct: 1.5, // MTN MoMo cashout/operator fee estimate
  orangeMomoFeePct: 1.5, // Orange Money cashout/operator fee estimate
  platformPayoutFeePct: 0.0, // Optional extra Lungobay withdrawal fee
  minPayoutXaf: 500,
  maxPayoutXaf: 500_000,
};

export function calculateSaleBreakdown(
  grossAmount: number,
  itemType: 'track' | 'ep' | 'beat',
  cfg: PlatformFeeConfig
): SaleFeeBreakdown {
  const safeGross = Math.max(0, Math.round(grossAmount));
  const fapshiPct = Math.max(0, Math.min(25, Number(cfg.fapshiCollectionFeePct) || 0));
  const profitPct = Math.max(
    0,
    Math.min(
      50,
      Number(itemType === 'beat' ? cfg.beatPlatformProfitPct : cfg.songPlatformProfitPct) || 0
    )
  );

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
  cfg: PlatformFeeConfig
): WithdrawalFeeBreakdown {
  const safeRequested = Math.max(0, Math.round(requestedAmount));
  const fapshiPct = Math.max(0, Math.min(20, Number(cfg.fapshiPayoutFeePct) || 0));
  const momoPct = Math.max(
    0,
    Math.min(20, Number(network === 'orange' ? cfg.orangeMomoFeePct : cfg.mtnMomoFeePct) || 0)
  );
  const platformPct = Math.max(0, Math.min(20, Number(cfg.platformPayoutFeePct) || 0));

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
