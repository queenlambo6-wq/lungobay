import { useState, useEffect, useRef } from 'react';
import {
  X,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  ExternalLink,
  Loader2,
  RefreshCw,
  AlertCircle,
  Smartphone,
} from 'lucide-react';
import {
  AuthUser,
  BeatLicenseTier,
  FapshiGatewayStatus,
  PaymentMethod,
  PurchaseRecord,
  Track,
} from '../types';
import { formatXAF } from '../data/catalog';
import { useI18n } from '../i18n';
import { api, ApiError } from '../api/client';
import { formatPaymentMethodLabel, isValidCameroonPhone } from '../utils/payment';

interface BuyModalProps {
  track: Track | null;
  user: AuthUser | null;
  fapshiStatus: FapshiGatewayStatus | null;
  onClose: () => void;
  onPurchaseSettled: (purchase: PurchaseRecord) => void;
  onOpenFullCheckout: (track: Track) => void;
}

export function BuyModal({
  track,
  user,
  fapshiStatus,
  onClose,
  onPurchaseSettled,
  onOpenFullCheckout,
}: BuyModalProps) {
  const { t, tierInfo, lang } = useI18n();
  const [method, setMethod] = useState<PaymentMethod>('mtn');
  const [phone, setPhone] = useState(
    fapshiStatus?.env === 'sandbox' ? '670000000' : user?.momoPhone || '677412890'
  );
  const [email, setEmail] = useState(user?.email || '');
  const [licenseTier, setLicenseTier] = useState<BeatLicenseTier>('lease');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [step, setStep] = useState<'form' | 'submitting' | 'awaiting' | 'done'>('form');
  const [pendingTxId, setPendingTxId] = useState<string | null>(null);
  const [fapshiTransId, setFapshiTransId] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('CREATED');
  const [settledPurchase, setSettledPurchase] = useState<PurchaseRecord | null>(null);
  const [checking, setChecking] = useState(false);

  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    stopPolling();
    setStep('form');
    setError('');
    setErrorCode(undefined);
    setLicenseTier('lease');
    setPendingTxId(null);
    setFapshiTransId(null);
    setHostedUrl(null);
    setSettledPurchase(null);
    setLiveStatus('CREATED');
    if (user?.email) setEmail(user.email);
  }, [track, user?.email]);

  useEffect(() => {
    return () => stopPolling();
  }, []);

  useEffect(() => {
    if (!track) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [track, onClose]);

  const checkStatusOnce = async (txId: string) => {
    setChecking(true);
    try {
      const res = await api.getPaymentStatus(txId);
      setLiveStatus(res.status);
      if (res.status === 'SUCCESSFUL' && res.purchase) {
        stopPolling();
        setSettledPurchase(res.purchase);
        onPurchaseSettled(res.purchase);
        setStep('done');
      } else if (res.status === 'FAILED' || res.status === 'EXPIRED') {
        stopPolling();
        setStep('form');
        setError(
          res.failureReason ||
            (res.status === 'EXPIRED'
              ? lang === 'fr'
                ? 'Le lien de paiement Fapshi a expiré.'
                : 'The Fapshi payment session expired.'
              : lang === 'fr'
                ? 'Paiement refusé par l’opérateur Mobile Money.'
                : 'Payment declined or cancelled on Mobile Money.')
        );
      }
    } catch (err) {
      // Keep polling on transient network blips
      if (err instanceof ApiError && err.status === 404) {
        stopPolling();
        setError(err.message);
        setStep('form');
      }
    } finally {
      setChecking(false);
    }
  };

  const startPolling = (txId: string) => {
    stopPolling();
    pollRef.current = window.setInterval(() => {
      void checkStatusOnce(txId);
    }, 3000);
  };

  if (!track) return null;

  const isBeat = track.kind === 'beat';
  const beatPrices = track.beatPrices ?? {
    lease: track.price,
    stems: Math.round(track.price * 2.2),
    exclusive: Math.round(track.price * 7),
  };
  const finalAmount = isBeat ? beatPrices[licenseTier] : track.price;
  const creatorShare = Math.round(finalAmount * 0.9);

  const handleConfirm = async () => {
    setError('');
    setErrorCode(undefined);

    if (method === 'fapshi') {
      setStep('submitting');
      try {
        const res = await api.initiateHostedPay({
          itemType: isBeat ? 'beat' : 'track',
          itemId: track.id,
          licenseTier: isBeat ? licenseTier : undefined,
          email: email.trim() || undefined,
        });
        setPendingTxId(res.transactionId);
        setFapshiTransId(res.fapshiTransId);
        setHostedUrl(res.checkoutUrl);
        setLiveStatus(res.status);
        setStep('awaiting');
        startPolling(res.transactionId);
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } catch (err) {
        setStep('form');
        if (err instanceof ApiError) {
          setError(err.message);
          setErrorCode(err.code);
        } else {
          setError('Could not initiate Fapshi hosted checkout.');
        }
      }
      return;
    }

    if (!isValidCameroonPhone(phone)) {
      setError(t('invalidMomoError'));
      return;
    }

    setStep('submitting');
    try {
      const res = await api.directPay({
        itemType: isBeat ? 'beat' : 'track',
        itemId: track.id,
        licenseTier: isBeat ? licenseTier : undefined,
        phone,
        network: method,
        email: email.trim() || undefined,
        payerName: user?.name,
      });

      setPendingTxId(res.transactionId);
      setFapshiTransId(res.fapshiTransId);
      setLiveStatus(res.status);

      if (res.status === 'SUCCESSFUL' && res.purchase) {
        setSettledPurchase(res.purchase);
        onPurchaseSettled(res.purchase);
        setStep('done');
      } else {
        setStep('awaiting');
        startPolling(res.transactionId);
      }
    } catch (err) {
      setStep('form');
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError('Could not reach Fapshi Mobile Money gateway.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="buy-modal-title" className="font-headline text-title-lg text-light-on-surface">
              {isBeat ? t('modalLicenseBeat') : t('modalBuyTrack')}
            </h3>
            <p className="font-mono text-[11px] text-light-on-surface-variant uppercase tracking-wide">
              Fapshi MoMo Gateway · {fapshiStatus?.env === 'live' ? 'LIVE' : 'SANDBOX'}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('close')}
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-light-surface-container-low text-light-on-surface-variant flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-title text-title-md text-light-on-surface truncate">{track.title}</p>
            <p className="font-body text-body-md text-light-on-surface-variant truncate">
              {track.artist} · {track.city}
              {isBeat && track.bpm ? ` · ${track.bpm} BPM` : ''}
            </p>
          </div>
          <span className="font-mono text-mono-md text-studio-red font-semibold tabular-nums shrink-0">
            {formatXAF(finalAmount)}
          </span>
        </div>

        {step === 'done' && settledPurchase ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-md bg-studio-black text-white p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1 min-w-0">
                <p className="font-label text-label-lg">
                  {t('paymentApprovedVia')}{' '}
                  {formatPaymentMethodLabel(settledPurchase.network, settledPurchase.phone)}
                </p>
                <p className="font-body text-body-md text-studio-muted">
                  {formatXAF(creatorShare)} · {t('zeroBuyerFeeNote', { creator: track.artist })}
                </p>
                {settledPurchase.fapshiTransId && (
                  <p className="font-mono text-[11px] text-studio-muted mt-1 break-all">
                    Fapshi Ref: {settledPurchase.fapshiTransId}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-md bg-studio-black text-white px-6 py-3 font-label text-label-lg hover:bg-studio-charcoal transition-colors"
            >
              {t('done')}
            </button>
          </div>
        ) : step === 'awaiting' ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-md bg-studio-black text-white p-4 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                {hostedUrl ? (
                  <ExternalLink className="w-5 h-5 text-studio-red shrink-0" />
                ) : (
                  <Smartphone className="w-5 h-5 text-studio-red shrink-0" />
                )}
                <p className="font-label text-label-lg">
                  {hostedUrl
                    ? lang === 'fr'
                      ? 'Finalisez sur la page Fapshi'
                      : 'Complete payment on Fapshi Checkout'
                    : lang === 'fr'
                      ? 'Validez la demande MoMo sur votre téléphone'
                      : 'Approve MoMo USSD prompt on your phone'}
                </p>
              </div>
              <p className="font-body text-body-md text-studio-muted">
                {hostedUrl
                  ? lang === 'fr'
                    ? 'Une fois le paiement validé sur Fapshi, votre téléchargement se débloque automatiquement.'
                    : 'Once paid on the Fapshi checkout page, your lossless download unlocks automatically.'
                  : lang === 'fr'
                    ? `Composez votre code PIN sur ${phone}. Vérification Fapshi en temps réel...`
                    : `Enter your Mobile Money PIN on ${phone}. Listening for Fapshi confirmation...`}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-studio-border font-mono text-[11px] text-studio-muted">
                <span>Ref: {fapshiTransId}</span>
                <span className="inline-flex items-center gap-1.5 text-white">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-studio-red" />
                  {liveStatus}
                </span>
              </div>
            </div>

            {hostedUrl && (
              <a
                href={hostedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-5 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors"
              >
                <span>{lang === 'fr' ? 'Ouvrir Fapshi Checkout' : 'Open Fapshi Checkout Page'}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checking || !pendingTxId}
                onClick={() => pendingTxId && void checkStatusOnce(pendingTxId)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-2.5 font-label text-label-sm text-light-on-surface hover:bg-studio-black hover:text-white transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>{lang === 'fr' ? 'Vérifier maintenant' : 'Check Status Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPolling();
                  setStep('form');
                }}
                className="rounded-md border border-light-outline-variant px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {isBeat && (
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t('selectLicenseTier')}
                </span>
                <div className="flex flex-col gap-2">
                  {(['lease', 'stems', 'exclusive'] as BeatLicenseTier[]).map((tier) => {
                    const info = tierInfo(tier);
                    const active = licenseTier === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setLicenseTier(tier)}
                        className={`rounded-md p-3 text-left transition-colors flex items-start justify-between gap-3 ${
                          active
                            ? 'bg-studio-black text-white border-2 border-studio-black'
                            : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-lg">{info.name}</p>
                          <p
                            className={`font-body text-xs mt-0.5 ${
                              active ? 'text-studio-muted' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {info.deliverables}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-mono-sm tabular-nums shrink-0 ${
                            active ? 'text-white' : 'text-studio-red'
                          }`}
                        >
                          {formatXAF(beatPrices[tier])}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {t('selectMomoNetwork')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('mtn');
                    setError('');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors whitespace-nowrap ${
                    method === 'mtn'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  MTN MoMo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('orange');
                    setError('');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors whitespace-nowrap ${
                    method === 'orange'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  Orange
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('fapshi');
                    setError('');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                    method === 'fapshi'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Fapshi Web</span>
                </button>
              </div>
            </div>

            {method === 'fapshi' ? (
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="modal-buyer-email"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  {lang === 'fr' ? 'Email pour reçu Fapshi (optionnel)' : 'Email for Fapshi receipt (optional)'}
                </label>
                <input
                  id="modal-buyer-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="fan@lungobay.cm"
                  className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-studio-black outline-none"
                />
                <p className="font-body text-xs text-light-on-surface-variant">
                  {lang === 'fr'
                    ? 'Redirige vers la page sécurisée Fapshi (MTN MoMo & Orange Money). Fonctionne immédiatement en Sandbox et en Live.'
                    : 'Opens official Fapshi Hosted Checkout (MTN MoMo & Orange Money). Works out-of-the-box in both Sandbox and Live.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="modal-momo-phone"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  {t('momoPhoneLabel')}
                </label>
                <input
                  id="modal-momo-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="+237 677 412 890"
                  className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:border-studio-black outline-none"
                />

                {fapshiStatus?.sandboxTestNumbers && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="font-label text-[11px] text-light-on-surface-variant">
                      Sandbox test:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('mtn');
                        setPhone(fapshiStatus.sandboxTestNumbers!.mtnSuccess);
                      }}
                      className="rounded bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] hover:border-studio-black"
                    >
                      MTN OK ({fapshiStatus.sandboxTestNumbers.mtnSuccess})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('orange');
                        setPhone(fapshiStatus.sandboxTestNumbers!.orangeSuccess);
                      }}
                      className="rounded bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] hover:border-studio-black"
                    >
                      OM OK ({fapshiStatus.sandboxTestNumbers.orangeSuccess})
                    </button>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 flex flex-col gap-1.5">
                <div className="flex items-start gap-2 text-studio-red">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="font-body text-xs">{error}</p>
                </div>
                {errorCode === 'FAPSHI_NOT_CONFIGURED' && (
                  <p className="font-mono text-[11px] text-light-on-surface-variant pl-6">
                    Add FAPSHI_COLLECTION_APIUSER &amp; FAPSHI_COLLECTION_APIKEY to .env and restart.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 text-light-on-surface-variant font-label text-label-sm">
              <ShieldCheck className="w-4 h-4 text-studio-red shrink-0" />
              <span>
                90% ({formatXAF(creatorShare)}) {t('zeroBuyerFeeNote', { creator: track.artist })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={step === 'submitting'}
              className="w-full rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-70 inline-flex items-center justify-center gap-2"
            >
              {step === 'submitting' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {step === 'submitting'
                  ? method === 'fapshi'
                    ? lang === 'fr'
                      ? 'Création du lien Fapshi...'
                      : 'Creating Fapshi Checkout...'
                    : t('sendingUssd')
                  : method === 'fapshi'
                    ? `${lang === 'fr' ? 'Payer via Fapshi' : 'Pay via Fapshi'} · ${formatXAF(finalAmount)}`
                    : t('payWithMomo', { amount: formatXAF(finalAmount) })}
              </span>
            </button>

            {!isBeat && track.epId && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullCheckout(track);
                }}
                className="inline-flex items-center justify-center gap-1.5 font-label text-label-sm text-light-on-surface hover:text-studio-red transition-colors"
              >
                <span>{t('orBuyFullEp')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
