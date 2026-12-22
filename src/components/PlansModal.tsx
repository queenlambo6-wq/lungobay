import { useState, useEffect, useRef } from 'react';
import {
  X,
  Crown,
  Sparkles,
  Check,
  Loader2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import type {
  AccountPlanDefinition,
  AccountTier,
  AuthUser,
  FapshiGatewayStatus,
  PaymentMethod,
} from '../types';
import { formatXAF } from '../data/catalog';
import { api, ApiError } from '../api/client';
import { isValidCameroonPhone } from '../utils/payment';

interface PlansModalProps {
  open: boolean;
  user: AuthUser | null;
  plans: AccountPlanDefinition[];
  fapshiStatus: FapshiGatewayStatus | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onTierUpgraded: () => Promise<void>;
}

const FALLBACK_PLANS: AccountPlanDefinition[] = [
  {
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
  {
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
  {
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
      'Lowest platform fee (50% off) on every beat & song sale',
      '10% automatic Gold discount when buying songs & beats',
    ],
  },
];

export function PlansModal({
  open,
  user,
  plans,
  fapshiStatus,
  onClose,
  onOpenAuth,
  onTierUpgraded,
}: PlansModalProps) {
  const list = plans.length > 0 ? plans : FALLBACK_PLANS;
  const currentTier: AccountTier = user?.accountTier || 'free';

  const [selectedTier, setSelectedTier] = useState<'featured' | 'gold' | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('mtn');
  const [phone, setPhone] = useState(
    fapshiStatus?.env === 'sandbox' ? '670000000' : user?.momoPhone || '677412890'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingTxId, setPendingTxId] = useState<string | null>(null);
  const [fapshiTransId, setFapshiTransId] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('');
  const [upgradedSuccess, setUpgradedSuccess] = useState(false);

  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopPolling();
      setSelectedTier(null);
      setError('');
      setPendingTxId(null);
      setFapshiTransId(null);
      setHostedUrl(null);
      setUpgradedSuccess(false);
    }
  }, [open]);

  useEffect(() => () => stopPolling(), []);

  if (!open) return null;

  const checkUpgradeStatus = async (txId: string) => {
    try {
      const res = await api.getPaymentStatus(txId);
      setLiveStatus(res.status);
      if (res.status === 'SUCCESSFUL') {
        stopPolling();
        await onTierUpgraded();
        setUpgradedSuccess(true);
      } else if (res.status === 'FAILED' || res.status === 'EXPIRED') {
        stopPolling();
        setPendingTxId(null);
        setError(res.failureReason || 'Fapshi MoMo upgrade payment did not complete.');
      }
    } catch {
      // ignore transient error while polling
    }
  };

  const handlePayUpgrade = async () => {
    if (!selectedTier) return;
    if (!user) {
      onClose();
      onOpenAuth();
      return;
    }
    setError('');

    if (method === 'fapshi') {
      setSubmitting(true);
      try {
        const res = await api.initiateHostedPay({
          itemType: 'subscription',
          itemId: selectedTier,
          email: user.email,
        });
        setPendingTxId(res.transactionId);
        setFapshiTransId(res.fapshiTransId);
        setHostedUrl(res.checkoutUrl);
        setLiveStatus(res.status);
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
        stopPolling();
        pollRef.current = window.setInterval(() => void checkUpgradeStatus(res.transactionId), 3000);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not start Fapshi checkout.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!isValidCameroonPhone(phone)) {
      setError('Enter a valid 9-digit Cameroon Mobile Money number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.directPay({
        itemType: 'subscription',
        itemId: selectedTier,
        phone,
        network: method,
        email: user.email,
        payerName: user.name,
      });
      setPendingTxId(res.transactionId);
      setFapshiTransId(res.fapshiTransId);
      setLiveStatus(res.status);
      if (res.status === 'SUCCESSFUL') {
        await onTierUpgraded();
        setUpgradedSuccess(true);
      } else {
        stopPolling();
        pollRef.current = window.setInterval(() => void checkUpgradeStatus(res.transactionId), 3000);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not trigger Fapshi MoMo prompt.');
    } finally {
      setSubmitting(false);
    }
  };

  const activePlanObj = selectedTier ? list.find((p) => p.id === selectedTier) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plans-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="plans-modal-title" className="font-headline text-headline-md text-light-on-surface">
              Lungobay Account Tiers — Free, Featured &amp; Gold
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Scale your uploads, unlock lower beat &amp; song commissions, get Featured/Gold discovery
              boosts, and enjoy Gold buyer discounts via Fapshi MoMo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Column Tier Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {list.map((plan) => {
            const isCurrent = user && currentTier === plan.id;
            const isGold = plan.id === 'gold';
            const isFeatured = plan.id === 'featured';
            const isSelected = selectedTier === plan.id;

            return (
              <div
                key={plan.id}
                className={`rounded-lg p-5 flex flex-col justify-between gap-4 border transition-colors ${
                  isGold
                    ? 'bg-studio-black text-white border-amber-500/60'
                    : isFeatured
                      ? 'bg-white border-2 border-studio-red'
                      : 'bg-light-surface-container-low border-light-outline-variant'
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {isGold && <Crown className="w-4 h-4 text-amber-400" />}
                      {isFeatured && <Sparkles className="w-4 h-4 text-studio-red" />}
                      <h3 className="font-headline text-title-lg">{plan.name}</h3>
                    </div>
                    {isCurrent && (
                      <span className="rounded bg-studio-red text-white px-2 py-0.5 font-mono text-[10px] uppercase">
                        Active
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="font-display text-headline-lg tabular-nums">
                      {plan.monthlyPriceXaf === 0 ? '0 XAF' : formatXAF(plan.monthlyPriceXaf)}
                    </p>
                    <p
                      className={`font-label text-xs ${
                        isGold ? 'text-studio-muted' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {plan.monthlyPriceXaf === 0 ? 'Forever free' : 'per 30 days · Fapshi MoMo'}
                    </p>
                  </div>

                  <ul className="flex flex-col gap-2 pt-2 border-t border-current/10">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2 font-body text-xs">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isGold ? 'text-amber-400' : 'text-studio-red'
                          }`}
                        />
                        <span className={isGold ? 'text-white/90' : 'text-light-on-surface-variant'}>
                          {h}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.id === 'free' ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-md bg-white border border-light-outline-variant text-light-on-surface-variant px-4 py-2.5 font-label text-label-sm"
                  >
                    {isCurrent ? 'Your Current Plan' : 'Included by Default'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        onClose();
                        onOpenAuth();
                        return;
                      }
                      setSelectedTier(plan.id as 'featured' | 'gold');
                      setError('');
                      setPendingTxId(null);
                      setUpgradedSuccess(false);
                    }}
                    className={`w-full rounded-md px-4 py-2.5 font-label text-label-sm transition-colors ${
                      isSelected
                        ? 'bg-studio-red text-white'
                        : isGold
                          ? 'bg-amber-400 text-studio-black hover:bg-amber-300 font-semibold'
                          : 'bg-studio-black text-white hover:bg-studio-red'
                    }`}
                  >
                    {isCurrent
                      ? 'Extend 30 Days'
                      : !user
                        ? 'Sign In to Upgrade'
                        : `Choose ${plan.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Inline Fapshi MoMo Checkout for Featured / Gold Upgrade */}
        {selectedTier && activePlanObj && (
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-title text-title-md text-light-on-surface">
                  Upgrade to {activePlanObj.name} · {formatXAF(activePlanObj.monthlyPriceXaf)}
                </p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Pay securely via Fapshi MoMo ({fapshiStatus?.env.toUpperCase() || 'SANDBOX'}) —
                  activates immediately upon confirmation.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['mtn', 'orange', 'fapshi'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`rounded px-3 py-1.5 font-label text-xs ${
                      method === m
                        ? 'bg-studio-black text-white'
                        : 'bg-white border border-light-outline-variant text-light-on-surface'
                    }`}
                  >
                    {m === 'mtn' ? 'MTN MoMo' : m === 'orange' ? 'Orange' : 'Fapshi Web'}
                  </button>
                ))}
              </div>
            </div>

            {upgradedSuccess ? (
              <div className="rounded-md bg-studio-black text-white p-4 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0" />
                <div>
                  <p className="font-label text-label-lg">
                    Account upgraded to {activePlanObj.name}!
                  </p>
                  <p className="font-body text-xs text-studio-muted">
                    Your badge, upload quota, and fee discounts are now active.
                  </p>
                </div>
              </div>
            ) : pendingTxId ? (
              <div className="rounded-md bg-studio-black text-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-xs">
                  <p className="font-sans font-semibold text-sm">
                    Awaiting Fapshi MoMo Approval ({liveStatus || 'CREATED'})
                  </p>
                  <p className="text-studio-muted">Ref: {fapshiTransId}</p>
                </div>
                <div className="flex items-center gap-2">
                  {hostedUrl && (
                    <a
                      href={hostedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-studio-red text-white px-3 py-1.5 font-label text-xs"
                    >
                      Open Fapshi <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void checkUpgradeStatus(pendingTxId)}
                    className="inline-flex items-center gap-1 rounded bg-studio-elevated border border-studio-border px-3 py-1.5 font-label text-xs text-white"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Check Status
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {method !== 'fapshi' && (
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+237 677 412 890"
                    className="flex-1 min-w-[200px] rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface"
                  />
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handlePayUpgrade()}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-6 py-2.5 font-label text-label-lg hover:bg-studio-red-hover disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Pay {formatXAF(activePlanObj.monthlyPriceXaf)} via Fapshi</span>
                </button>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 text-studio-red text-xs font-body">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
